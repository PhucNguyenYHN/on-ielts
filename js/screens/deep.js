// Nạp sâu ghi nhớ (hồ sơ CONFIG.aio): phân loại từ (Bỏ qua / Học / Biết rồi), đủ 5 từ "Học" thì vào vòng học
// 5 dạng: chép từ → chọn nghĩa → nghe gõ → điền vào câu → nói từ (hoặc viết từ nếu máy không nhận giọng).
// Sai thì xem lại thẻ và gặp lại từ đó ở cuối vòng. Xong vòng, điểm nhớ đưa vào lịch ôn (srs).
import * as store from '../store.js';
import { esc, shuffle } from '../util.js';
import { say, stop } from '../tts.js';
import { review, known } from '../srs.js';
import { sttSupport, sttError, listen, compare } from '../speech.js';
import { confetti } from '../fx.js';
import { addXP } from '../xp.js';
import { loadPath, saveLesson, nextLessons } from '../path.js';
import { lessonHref } from './path.js';

const PART = 5;
const eq = (a, b) => String(a).trim().toLowerCase().replace(/\s+/g, ' ') === String(b).toLowerCase();

export default async function deep(view, [id]) {
  const P = await loadPath();
  const lesson = P.lessonOf(id);
  if (!lesson || lesson.type !== 'words') { view.innerHTML = '<div class="card"><h3>Không tìm thấy bài</h3><a class="btn" href="#/path">Về Lộ trình</a></div>'; return; }
  const W = w => P.byW[w];
  const lang = () => store.get().prefs?.accent || 'en-GB';
  let onKey = null;
  const setKey = fn => { onKey = fn; };
  // Phím số và Enter đã dùng để chọn thì chặn lại, để không bị gõ tiếp vào ô nhập của bước sau
  const keyH = e => {
    if (!onKey || e.ctrlKey || e.altKey || e.metaKey) return;
    if (/^[1-4]$/.test(e.key) && e.target.matches?.('input')) return;
    const fn = onKey;
    if (/^[1-4]$|^Enter$/.test(e.key)) e.preventDefault();
    fn(e);
  };
  document.addEventListener('keydown', keyH);
  let liveRec = null;
  const cleanup = () => { document.removeEventListener('keydown', keyH); liveRec?.stop(); stop(); };

  const top = (label, k, n) => `<div class="aio-top"><a class="btn ghost" href="#/path/w/${lesson.id}" data-leave>← ${esc(lesson.title)}</a>
    <div class="aio-title"><span class="muted small">${esc(lesson.chapter.title)} · Nạp sâu</span><b>${label}</b></div><span class="badge">${k}/${n}</span></div>
    <div class="bar"><i style="width:${k / n * 100}%"></i></div>`;
  const card = (v, { full = true, ex = true } = {}) => `<div class="card flash aio-card">
    <div class="row" style="justify-content:center;gap:8px"><div class="word">${esc(v.w)}</div><button class="say" data-say>🔊</button></div>
    <div class="pos">${esc(v.p || '')} ${v.i ? `· /${esc(v.i.split(' · ')[0])}/` : ''}</div>
    ${full ? `<div class="vn">${esc(v.vn)}</div>${v.en ? `<p class="small"><span class="badge">EN</span> ${esc(v.en)}</p>` : ''}` : ''}
    ${full && ex && v.ex ? `<div class="aio-ex"><b>${esc(v.ex)}</b>${v.exvn ? `<div class="muted small">${esc(v.exvn)}</div>` : ''}</div>` : ''}</div>`;
  const bindSay = (v, text = v.w) => { view.querySelector('[data-say]')?.addEventListener('click', () => { stop(); say(text, { lang: lang() }); }); };

  // ---- Bước phân loại ----
  let pool = lesson.words.filter(w => W(w) && !store.get().srs[w]);
  const learnList = [];
  if (!pool.length) {
    view.innerHTML = `${top('Đã học hết từ của bài', 1, 1)}<div class="card result-big"><h3>Các từ của bài đã ở trong lịch ôn ✓</h3>
      <p class="meta">Có thể học lại cả ${lesson.words.length} từ, hoặc ôn bằng flashcard.</p>
      <div class="row" style="justify-content:center"><button class="btn" data-redo>Học lại cả bài</button><a class="btn ghost" href="#/flash/${lesson.id}">Nạp nhanh với Flashcard</a></div></div>`;
    view.querySelector('[data-redo]').onclick = () => { pool = lesson.words.filter(W); sortStep(0); };
    return cleanup;
  }
  sortStep(0);
  return cleanup;

  function sortStep(k) {
    if (learnList.length >= PART || k >= pool.length) return learnList.length ? rounds() : finish([]);
    const v = W(pool[k]);
    view.innerHTML = `${top('Phân loại từ mới', learnList.length, PART)}
      <p class="muted small">Chọn cho từng từ: <b>Học</b>, <b>Biết rồi</b> (vào thẳng lịch ôn) hoặc <b>Bỏ qua</b> (để lần sau). Đủ ${PART} từ Học là vào bài.</p>
      ${card(v)}
      <div class="aio-3btn"><button data-a="skip"><kbd>1</kbd> Bỏ qua</button><button class="main" data-a="learn"><kbd>2</kbd> Học</button><button data-a="know"><kbd>3</kbd> Biết rồi</button></div>`;
    bindSay(v); say(v.w, { lang: lang() });
    const act = a => {
      if (a === 'learn') learnList.push(v.w);
      if (a === 'know') store.update(s => { s.srs[v.w] = known(s.srs[v.w]); });
      sortStep(k + 1);
    };
    view.querySelectorAll('[data-a]').forEach(b => { b.onclick = () => act(b.dataset.a); });
    setKey(e => { const a = { 1: 'skip', 2: 'learn', 3: 'know' }[e.key]; if (a) act(a); });
  }

  // ---- Vòng học 5 dạng ----
  function rounds() {
    const speakOK = sttSupport();
    const R = ['copy', 'meaning', 'listen', 'cloze', speakOK ? 'speak' : 'write'];
    const NAME = { copy: 'Chép lại từ', meaning: 'Chọn nghĩa đúng', listen: 'Nghe rồi gõ từ', cloze: 'Điền từ vào câu', speak: 'Nói từ tiếng Anh', write: 'Nhìn nghĩa, viết từ' };
    const err = Object.fromEntries(learnList.map(w => [w, 0]));
    const total = R.length * learnList.length;
    let r = 0, q = shuffle(learnList), step = 0;

    const next = () => {
      if (!q.length) { r++; roundFails = {}; if (r >= R.length) return finish(learnList, err); q = shuffle(learnList); }
      show(q[0]);
    };
    const pass = () => { q.shift(); step++; next(); };
    let roundFails = {};
    const fail = (w, note = '') => {
      roundFails[w] = (roundFails[w] || 0) + 1;
      if (roundFails[w] === 1) err[w]++; // mỗi vòng tính tối đa một lỗi cho một từ
      q.shift();
      if (roundFails[w] < 3) q.push(w); // gặp lại cuối vòng, tối đa 2 lần để vòng không kéo dài mãi
      else step++;
      const v = W(w);
      view.querySelector('.aio-ex-area').innerHTML = `<div class="aio-msg"><b class="bad-t">Chưa đúng.</b> ${note} ${roundFails[w] < 3 ? 'Xem lại thẻ, từ này sẽ quay lại cuối vòng.' : 'Xem lại thẻ rồi sang từ khác, từ này sẽ được ôn sớm.'}</div>${card(v)}
        <button class="btn block" data-cont>Tiếp tục ↵</button>`;
      bindSay(v);
      view.querySelector('[data-cont]').onclick = next;
      setKey(e => { if (e.key === 'Enter') next(); });
    };
    const good = () => { const a = view.querySelector('.aio-ex-area'); a.insertAdjacentHTML('beforeend', '<div class="aio-msg"><b class="good-t">Đúng rồi!</b></div>'); setKey(null); setTimeout(pass, 550); };

    function show(w) {
      const v = W(w), kind = R[r];
      view.innerHTML = `${top(NAME[kind], Math.min(step, total), total)}<p class="eyebrow">Vòng ${r + 1}/${R.length} · ${NAME[kind]}</p><div class="aio-ex-area"></div>`;
      const area = view.querySelector('.aio-ex-area');
      const input = (ph, check) => {
        area.insertAdjacentHTML('beforeend', `<input class="inp aio-in" placeholder="${ph}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"><button class="btn block" data-ok>Kiểm tra ↵</button>`);
        const inp = area.querySelector('.aio-in');
        const go = () => { if (inp.value.trim()) check(inp.value); };
        area.querySelector('[data-ok]').onclick = go;
        setKey(e => { if (e.key === 'Enter') go(); });
        inp.focus();
      };
      if (kind === 'copy') {
        area.innerHTML = card(v);
        bindSay(v); say(v.w, { lang: lang() });
        input('Chép lại từ để ghi nhớ', x => eq(x, v.w) ? good() : fail(w, `Đáp án: <b>${esc(v.w)}</b>.`));
      } else if (kind === 'meaning') {
        const others = shuffle([...learnList.filter(x => x !== w), ...lesson.words.filter(x => !learnList.includes(x))]).slice(0, 3).map(x => W(x)?.vn).filter(Boolean);
        const opts = shuffle([v.vn, ...others]);
        area.innerHTML = `${card(v, { full: false })}<p class="eyebrow">Chọn nghĩa đúng</p><div class="aio-opts">${opts.map((o, k) => `<button data-o="${k}"><kbd>${k + 1}</kbd> ${esc(o)}</button>`).join('')}</div>`;
        bindSay(v); say(v.w, { lang: lang() });
        const pick = k => {
          const ok = opts[k] === v.vn;
          area.querySelectorAll('[data-o]').forEach((b, j) => { b.disabled = true; if (opts[j] === v.vn) b.classList.add('ok'); else if (j === k) b.classList.add('bad'); });
          if (ok) good(); else setTimeout(() => fail(w), 700);
        };
        area.querySelectorAll('[data-o]').forEach(b => { b.onclick = () => pick(+b.dataset.o); });
        setKey(e => { const k = +e.key - 1; if (k >= 0 && k < opts.length) pick(k); });
      } else if (kind === 'listen') {
        area.innerHTML = `<div class="card flash aio-card"><button class="rec-big" data-say>🔊 Nghe lại</button><div class="pos">${esc(v.p || '')}</div></div>`;
        bindSay(v); say(v.w, { lang: lang() });
        input('Gõ từ vừa nghe', x => eq(x, v.w) ? good() : fail(w, `Đáp án: <b>${esc(v.w)}</b>.`));
      } else if (kind === 'cloze') {
        const re = new RegExp(v.w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        const has = re.test(v.ex || '');
        const blank = has ? esc(v.ex).replace(re, '<span class="aio-blank">_____</span>') : `${esc(v.vn)}`;
        area.innerHTML = `<div class="card aio-card"><p class="aio-cloze">${blank}</p>${has && v.exvn ? `<p class="muted small">${esc(v.exvn)}</p>` : ''}<p class="muted small">Gợi ý: bắt đầu bằng "${esc(v.w[0])}", ${v.w.length} ký tự</p></div>`;
        input('Gõ từ còn thiếu', x => eq(x, v.w) ? (say(v.ex || v.w, { lang: lang() }), good()) : fail(w, `Đáp án: <b>${esc(v.w)}</b>.`));
      } else if (kind === 'write') {
        area.innerHTML = `<div class="card aio-card"><div class="vn">${esc(v.vn)}</div><div class="pos">${esc(v.p || '')}</div></div>`;
        input('Gõ từ tiếng Anh', x => eq(x, v.w) ? good() : fail(w, `Đáp án: <b>${esc(v.w)}</b>.`));
      } else if (kind === 'speak') {
        area.innerHTML = `<div class="card aio-card"><div class="vn">${esc(v.vn)}</div><div class="pos">${esc(v.p || '')}</div>
          <button class="rec-big" data-mic>🎙 Bấm rồi nói từ tiếng Anh</button><div class="aio-msg" data-m></div>
          <button class="btn ghost" data-giveup>Chưa nói được, xem đáp án</button></div>`;
        const btn = area.querySelector('[data-mic]'), m = area.querySelector('[data-m]');
        let timer = 0;
        const stopRec = async () => {
          if (!liveRec) return;
          const r0 = liveRec; liveRec = null; clearTimeout(timer);
          btn.textContent = '…';
          const { text, error } = await r0.stop();
          btn.textContent = '🎙 Nói lại'; btn.classList.remove('on');
          if (!text) { m.textContent = sttError(error || 'no-speech'); return; }
          if (compare(v.w, text).score === 1) good();
          else m.innerHTML = `<span class="bad-t">Máy nghe thành:</span> <i>${esc(text)}</i>. Thử lại, hoặc xem đáp án.`;
        };
        btn.onclick = () => {
          if (liveRec) return stopRec();
          btn.textContent = '■ Đang nghe…'; btn.classList.add('on'); m.textContent = '';
          liveRec = listen({ lang: 'en-US', onText: t => { if (compare(v.w, t).score === 1) { clearTimeout(timer); timer = setTimeout(stopRec, 300); } }, onError: e => { m.textContent = sttError(e); } });
          timer = setTimeout(stopRec, 5000);
        };
        area.querySelector('[data-giveup]').onclick = () => { liveRec?.stop(); liveRec = null; say(v.w, { lang: lang() }); fail(w, `Đáp án: <b>${esc(v.w)}</b>. Nghe rồi đọc theo vài lần.`); };
        setKey(e => { if (e.key === 'Enter') btn.click(); });
      }
    }
    next();
  }

  function finish(list, err = {}) {
    setKey(null);
    // Điểm nhớ: không sai lần nào = Nhớ, sai 1 lần = Khó, sai từ 2 lần = Quên (gặp lại sớm)
    store.update(s => { list.forEach(w => { s.srs[w] = review(s.srs[w], err[w] === 0 ? 2 : err[w] === 1 ? 1 : 0); }); });
    list.forEach(w => store.logAttempt({ item: w, skill: 'V', type: 'V-deep', correct: err[w] === 0 }));
    addXP(store, 3 * list.length);
    const s = store.get();
    const left = lesson.words.filter(w => W(w) && !s.srs[w]);
    if (!left.length) saveLesson(store, lesson.id, list.length ? Math.round(list.filter(w => err[w] === 0).length / list.length * 100) : 100);
    const [nx] = nextLessons(store.get(), P.lessons);
    view.innerHTML = `<div class="card result-big pass"><h2>${list.length ? 'Xong vòng học 🎉' : 'Đã phân loại xong'}</h2>
      ${list.length ? `<div class="aio-list">${list.map(w => `<div><b>${esc(w)}</b> <span class="muted small">${esc(W(w).vn)}</span> ${err[w] ? `<span class="badge warn">sai ${err[w]} dạng</span>` : '<span class="badge done">nhớ</span>'}</div>`).join('')}</div>` : ''}
      <p class="meta">${left.length ? `Còn ${left.length} từ của bài chưa học (đã bỏ qua).` : 'Cả bài đã vào lịch ôn. Từ sai nhiều sẽ quay lại sớm trong Ôn thẻ.'}</p>
      <div class="row" style="justify-content:center;margin-top:10px">${left.length ? `<a class="btn" href="#/deep/${lesson.id}" data-again>Học tiếp ${left.length} từ</a>` : nx ? `<a class="btn" href="${lessonHref(nx)}">Bài tiếp: ${esc(nx.title)} →</a>` : ''}
        <a class="btn ghost" href="#/path">Về Lộ trình</a></div></div>`;
    view.querySelector('[data-again]')?.addEventListener('click', e => { e.preventDefault(); pool = left; learnList.length = 0; sortStep(0); });
    if (list.length) confetti(60);
  }
}
