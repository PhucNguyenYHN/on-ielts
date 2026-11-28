// Phát âm (kiểu AIO): #/phon (bảng 44 âm), #/phon/<id> (một âm), #/phon/<id>/<listen|phrase|sentence> (luyện).
// Nội dung: content/phonemes.json. Tiến độ: state.phon[id][part] = { best (0..100), ts }; xong khi best >= 80.
import * as store from '../store.js';
import { esc, shuffle, loadContent } from '../util.js';
import { say, stop } from '../tts.js';
import { sttSupport, sttError, listen, compare } from '../speech.js';
import { addXP } from '../xp.js';
import { confetti } from '../fx.js';

const PARTS = ['listen', 'phrase', 'sentence'];
const PASS = 80; // % để coi là xong một phần
const LISTEN_N = 10;
const GROUPS = ['Nguyên âm đơn', 'Nguyên âm đôi', 'Phụ âm'];
const TITLE = { listen: 'Thử thách nghe', phrase: 'Cụm từ', sentence: 'Câu' };

const lang = () => store.get().prefs?.accent || 'en-GB';
const best = (id, part) => store.get().phon?.[id]?.[part]?.best || 0;
const doneCount = id => PARTS.filter(p => best(id, p) >= PASS).length;
const loud = w => `<button class="say" data-say="${esc(w)}" title="Nghe" aria-label="Nghe ${esc(w)}">🔊</button>`;
const squares = (n, total) => `<span class="phon-sq">${Array.from({ length: total }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join('')}</span>`;

export default async function phon(view, [id, part]) {
  const data = await loadContent('phonemes');
  const cleanups = [];
  const onClickSay = e => {
    const b = e.target.closest('[data-say]');
    if (b) say(b.dataset.say, { lang: lang() });
  };
  view.addEventListener('click', onClickSay);
  const cleanup = () => { stop(); view.removeEventListener('click', onClickSay); cleanups.forEach(f => f()); };

  if (!id) hub();
  else {
    const ph = data.find(p => p.id === id);
    if (!ph) view.innerHTML = '<a class="btn ghost" href="#/phon">← Phát âm</a><p>Không tìm thấy âm này.</p>';
    else if (PARTS.includes(part)) practice(ph, part);
    else detail(ph);
  }
  return cleanup;

  // ---------- Bảng âm ----------
  function hub() {
    const draw = () => {
      const acc = lang();
      const total = data.length * PARTS.length;
      const done = data.reduce((n, p) => n + doneCount(p.id), 0);
      view.innerHTML = `<div class="aio-hub-head"><p class="eyebrow">${done}/${total} phần đã xong · ${data.length} âm</p><h1>Phát âm.</h1>
        <p>Nghe, so cặp dễ nhầm, rồi đọc to cụm từ và câu. Anh chọn một âm bên dưới để bắt đầu.</p>
        <div class="seg phon-acc" style="margin-top:12px"><button data-acc="en-GB" class="${acc === 'en-GB' ? 'on' : ''}">Giọng Anh (UK)</button><button data-acc="en-US" class="${acc === 'en-US' ? 'on' : ''}">Giọng Mỹ (US)</button></div></div>
        ${GROUPS.map(g => `<h2>${esc(g)}</h2><div class="phon-grid">${data.filter(p => p.group === g).map(p => {
          const n = doneCount(p.id);
          return `<a class="phon-cell ${n === PARTS.length ? 'done' : ''}" href="#/phon/${encodeURIComponent(p.id)}">
            <b class="phon-sym">${esc(p.ipa)}</b><span class="phon-key">${esc(p.key)}</span><span class="muted small">${n}/${PARTS.length}</span></a>`;
        }).join('')}</div>`).join('')}`;
      view.querySelectorAll('[data-acc]').forEach(b => {
        b.onclick = () => { store.update(s => { (s.prefs ||= {}).accent = b.dataset.acc; }); draw(); };
      });
    };
    draw();
  }

  // ---------- Trang một âm ----------
  function detail(ph) {
    const pairs = ph.pairs || [];
    const parts = [
      ['listen', `Thử thách nghe (${LISTEN_N})`, LISTEN_N, pairs.length ? 'Nghe một từ, chọn đúng từ trong cặp.' : 'Nghe một từ, chọn đúng từ trong 3 từ.'],
      ['phrase', `Cụm từ (${ph.phrases.length})`, ph.phrases.length, 'Nghe mẫu rồi đọc lại.'],
      ['sentence', `Câu (${ph.sentences.length})`, ph.sentences.length, 'Nghe mẫu rồi đọc cả câu.'],
    ];
    view.innerHTML = `<div class="aio-top"><a class="btn ghost" href="#/phon">← Phát âm</a>
        <div class="aio-title"><span class="muted small">${esc(ph.group)}</span><b>/${esc(ph.ipa)}/ · ${esc(ph.key)}</b></div>
        <span class="badge ${doneCount(ph.id) === PARTS.length ? 'done' : ''}">${doneCount(ph.id)}/${PARTS.length}</span></div>
      <div class="phon-cols">
        <div>
          <div class="card phon-hero"><div class="phon-huge">${esc(ph.ipa)}</div>
            <div class="phon-keyline"><b>${esc(ph.key)}</b>${loud(ph.key)}</div>
            <div class="aio-chips">${ph.words.map(w => `<span>${esc(w)} ${loud(w)}</span>`).join('')}</div></div>
          ${pairs.length ? `<div class="card"><h2 style="margin:0 0 8px">Cặp dễ nhầm.</h2>${pairs.map(([a, b]) =>
            `<div class="phon-pair"><span>${esc(a)} ${loud(a)}</span><em class="muted">vs</em><span>${esc(b)} ${loud(b)}</span></div>`).join('')}</div>` : ''}
          <div class="card"><h2 style="margin:0 0 8px">Cách đọc.</h2>
            <p><b>Miệng:</b> ${esc(ph.how.mouth)}</p><p><b>Môi:</b> ${esc(ph.how.lips)}</p><p><b>Lưỡi:</b> ${esc(ph.how.tongue)}</p>
            <p class="muted small">${esc(ph.note)}</p></div>
          <div class="phon-vn"><b>Người Việt hay nhầm</b><p>${esc(ph.vn.replace(/^Người Việt hay nhầm:\s*/, ''))}</p></div>
        </div>
        <div>${parts.map(([p, label, n, hint]) => {
          const b = best(ph.id, p), filled = Math.round(b / 100 * n);
          return `<a class="card phon-part ${b >= PASS ? 'done' : ''}" href="#/phon/${encodeURIComponent(ph.id)}/${p}">
            <div class="row"><b>${esc(label)}</b>${b >= PASS ? '<span class="badge done">Xong</span>' : ''}</div>
            <p class="muted small" style="margin:4px 0 8px">${esc(hint)}</p>${squares(filled, n)}
            <span class="muted small">Tốt nhất: ${b}%</span></a>`;
        }).join('')}</div>
      </div>`;
  }

  // ---------- Luyện ----------
  function practice(ph, kind) {
    const back = `#/phon/${encodeURIComponent(ph.id)}`;
    const top = (sub) => `<div class="aio-top"><a class="btn ghost" href="${back}">← /${esc(ph.ipa)}/</a>
      <div class="aio-title"><span class="muted small">${esc(TITLE[kind])}</span><b>/${esc(ph.ipa)}/ · ${esc(ph.key)}</b></div><span class="badge">${sub}</span></div>`;
    const keyHandlers = [];
    const onKey = e => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      keyHandlers.forEach(f => f(e));
    };
    document.addEventListener('keydown', onKey);
    cleanups.push(() => document.removeEventListener('keydown', onKey));

    // Ghi tiến độ; trả true nếu vừa xong lần đầu
    const save = pct => {
      const prev = best(ph.id, kind);
      store.update(s => { ((s.phon ||= {})[ph.id] ||= {})[kind] = { best: Math.max(prev, pct), ts: Date.now() }; });
      if (prev < PASS && pct >= PASS) { addXP(store, 5); return true; }
      return false;
    };
    const attempt = correct => store.logAttempt({ item: ph.id + ':' + kind, skill: 'S', type: 'P-' + kind, correct });
    const resultHtml = (text, pct, first) => `<div class="card phon-result"><p class="eyebrow">Kết quả</p><h1>${esc(text)}</h1>
      <p>${pct >= PASS ? 'Đạt rồi' + (first ? ', anh nhận 5 XP.' : '.') : `Cần từ ${PASS}% để tính là xong. Anh luyện lại nhé.`}</p>
      <div class="row"><button class="btn" data-again>Làm lại</button><a class="btn ghost" href="${back}">Về trang âm</a></div></div>`;

    if (kind === 'listen') listenPart();
    else phrasePart();

    // Thử thách nghe: 10 lượt; có cặp thì chọn 1 trong 2, không có cặp thì chọn 1 trong 3 từ.
    function listenPart() {
      const pairs = ph.pairs || [];
      const others = data.filter(p => p.id !== ph.id).flatMap(p => p.words);
      const makeRound = () => {
        if (pairs.length) {
          const pr = pairs[Math.floor(Math.random() * pairs.length)];
          return { answer: pr[Math.random() < 0.5 ? 0 : 1], options: pr };
        }
        const w = ph.words[Math.floor(Math.random() * ph.words.length)];
        const d = shuffle(others.filter(x => x !== w)).slice(0, 2);
        return { answer: w, options: shuffle([w, ...d]) };
      };
      let rounds, i, right, answered;
      const start = () => { rounds = Array.from({ length: LISTEN_N }, makeRound); i = 0; right = 0; answered = false; draw(true); };
      const play = () => say(rounds[i].answer, { lang: lang() });
      const draw = auto => {
        const r = rounds[i];
        view.innerHTML = `${top(`${i + 1}/${LISTEN_N}`)}<div class="card phon-quiz">
          <p class="muted">Máy đọc một từ. Anh chọn từ đã nghe.</p>
          <div class="row phon-q-actions"><button class="btn" data-replay>🔊 Nghe lại</button><button class="btn ghost" data-skip ${answered ? 'disabled' : ''}>Bỏ qua</button></div>
          <div class="aio-opts phon-opts">${r.options.map((w, k) => `<button data-opt="${k}"><span class="kbd">${k + 1}</span> ${esc(w)}</button>`).join('')}</div>
          <p class="phon-ans" data-ans></p>
          ${answered ? `<button class="btn block" data-next>${i + 1 >= LISTEN_N ? 'Xem kết quả' : 'Tiếp'} →</button>` : ''}</div>`;
        if (auto) play();
      };
      const pick = k => {
        if (answered) return;
        answered = true;
        const r = rounds[i], ok = k >= 0 && r.options[k] === r.answer;
        if (ok) right++;
        attempt(ok);
        draw(false);
        view.querySelectorAll('[data-opt]').forEach(b => {
          const w = r.options[+b.dataset.opt];
          if (w === r.answer) b.classList.add('ok');
          else if (+b.dataset.opt === k) b.classList.add('bad');
          b.disabled = true;
        });
        view.querySelector('[data-ans]').innerHTML = ok ? '<b class="good-t">Đúng rồi.</b>' : `<b class="bad-t">${k < 0 ? 'Đã bỏ qua.' : 'Chưa đúng.'}</b> Đáp án: <b>${esc(r.answer)}</b>`;
      };
      const next = () => {
        if (!answered) return;
        if (i + 1 < LISTEN_N) { i++; answered = false; draw(true); return; }
        const pct = right * 10, first = save(pct);
        if (first) confetti();
        view.innerHTML = top('Xong') + resultHtml(`${right}/${LISTEN_N}`, pct, first);
        answered = null;
      };
      view.onclick = e => {
        if (e.target.closest('[data-replay]')) play();
        else if (e.target.closest('[data-skip]')) pick(-1);
        else if (e.target.closest('[data-next]')) next();
        else if (e.target.closest('[data-again]')) start();
        else { const b = e.target.closest('[data-opt]'); if (b) pick(+b.dataset.opt); }
      };
      keyHandlers.push(e => {
        if (answered === null) return;
        if (e.key >= '1' && e.key <= '3') { if (+e.key <= rounds[i].options.length) pick(+e.key - 1); }
        else if (e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); next(); }
        else if (e.key === 'r' || e.key === 'R') play();
      });
      start();
    }

    // Cụm từ / Câu: nghe mẫu, nói, máy chấm từng từ.
    function phrasePart() {
      const items = kind === 'phrase' ? ph.phrases : ph.sentences;
      const canSpeak = sttSupport();
      let i = 0, passed, rec = null, timer = 0, shown = null; // shown = kết quả chấm của mục hiện tại
      const start = () => { passed = items.map(() => false); i = 0; shown = null; draw(); };
      const words = () => shown
        ? shown.words.map(x => `<span class="${x.ok ? 'good-t' : 'bad-t'}">${esc(x.w)}</span>`).join(' ')
        : esc(items[i]);
      const draw = () => {
        view.innerHTML = `${top(`${i + 1}/${items.length}`)}<div class="card phon-quiz">
          <p class="eyebrow">${kind === 'phrase' ? 'Cụm từ' : 'Câu'} ${i + 1}</p>
          <p class="phon-target" data-target>${words()}</p>
          <div class="row phon-q-actions"><button class="btn ghost" data-model>🔊 Nghe mẫu <span class="kbd">1</span></button>
            ${canSpeak ? '<button class="btn" data-mic>🎙 Nói <span class="kbd">2</span></button>' : `<button class="btn" data-mark ${passed[i] ? 'disabled' : ''}>${passed[i] ? 'Đã luyện' : 'Đã luyện xong mục này'}</button>`}</div>
          <p class="small" data-msg>${canSpeak ? '' : '<span class="muted">Máy này không nhận giọng nói nên chỉ nghe mẫu và tự đánh dấu.</span>'}</p>
          <button class="btn block" data-next>${i + 1 >= items.length ? 'Xem kết quả' : 'Tiếp'} →</button></div>`;
      };
      const msg = html => { const m = view.querySelector('[data-msg]'); if (m) m.innerHTML = html; };
      const model = () => say(items[i], { lang: lang() });
      const setMic = on => {
        const b = view.querySelector('[data-mic]');
        if (b) { b.innerHTML = on ? '■ Đang nghe… bấm để dừng' : '🎙 Nói lại <span class="kbd">2</span>'; b.classList.toggle('on', on); }
      };
      async function mic() {
        if (!canSpeak) return;
        if (rec) return finishMic();
        stop();
        shown = null;
        view.querySelector('[data-target]').textContent = items[i];
        setMic(true); msg('');
        const target = items[i];
        rec = listen({ lang: lang(), onText: t => { if (compare(target, t).score >= 1) { clearTimeout(timer); timer = setTimeout(finishMic, 400); } }, onError: e => msg(esc(sttError(e))) });
        timer = setTimeout(finishMic, 9000);
      }
      async function finishMic() {
        clearTimeout(timer);
        const r = rec; if (!r) return;
        rec = null;
        const { text, error } = await r.stop();
        setMic(false);
        if (!text) return msg(`<b class="bad-t">${esc(sttError(error || 'no-speech'))}</b>`);
        const c = compare(items[i], text), ok = c.score >= PASS / 100;
        shown = c;
        view.querySelector('[data-target]').innerHTML = words();
        if (ok) passed[i] = true;
        attempt(ok);
        msg(ok ? `<b class="good-t">Tốt, đạt ${Math.round(c.score * 100)}%.</b>` : `<b class="bad-t">Chưa đạt (${Math.round(c.score * 100)}%).</b> Máy nghe thành: <i>${esc(text)}</i>. Từ đỏ là chưa nghe ra, anh nói chậm và rõ hơn nhé.`);
      }
      const mark = () => { passed[i] = true; attempt(true); const b = view.querySelector('[data-mark]'); if (b) { b.disabled = true; b.textContent = 'Đã luyện'; } };
      const next = () => {
        if (rec) { clearTimeout(timer); rec.stop(); rec = null; }
        stop();
        if (i + 1 < items.length) { i++; shown = null; draw(); return; }
        const n = passed.filter(Boolean).length, pct = Math.round(n / items.length * 100), first = save(pct);
        if (first) confetti();
        view.innerHTML = top('Xong') + resultHtml(`${n}/${items.length}`, pct, first);
        i = -1;
      };
      view.onclick = e => {
        if (e.target.closest('[data-model]')) model();
        else if (e.target.closest('[data-mic]')) mic();
        else if (e.target.closest('[data-mark]')) mark();
        else if (e.target.closest('[data-next]')) next();
        else if (e.target.closest('[data-again]')) start();
      };
      keyHandlers.push(e => {
        if (i < 0) return;
        if (e.key === '1') model();
        else if (e.key === '2') mic();
        else if (e.key === 'Enter' || e.key === 'ArrowRight') { e.preventDefault(); next(); }
      });
      cleanups.push(() => { clearTimeout(timer); if (rec) { rec.stop(); rec = null; } });
      start();
    }
  }
}
