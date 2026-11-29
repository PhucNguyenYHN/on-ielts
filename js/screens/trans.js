// Đọc & dịch (hồ sơ CONFIG.aio): #/trans/<bài>. Dịch từng câu Việt → Anh.
// Tầng 1 (trên máy): so với các bản dịch mẫu, lấy bản gần nhất, báo "Khớp x/y từ" và gạch chân từ khác mẫu.
// Tầng 2 (khi bấm "Bản dịch của tôi cũng đúng!"): gửi máy chủ; có Gemini thì chấm ngay, không thì routine tối chấm.
// Câu chờ chấm lưu ở state.trq = [{ id, lesson, vi, given, ts, res? }].
import * as store from '../store.js';
import { esc, shuffle } from '../util.js';
import { say, stop } from '../tts.js';
import { confetti } from '../fx.js';
import { loadPath, saveLesson, nextLessons, lessonHref } from '../path.js';
import { addXP } from '../xp.js';

const EXPAND = { "i'm": 'i am', "you're": 'you are', "he's": 'he is', "she's": 'she is', "it's": 'it is', "we're": 'we are', "they're": 'they are',
  "i've": 'i have', "you've": 'you have', "we've": 'we have', "they've": 'they have', "don't": 'do not', "doesn't": 'does not', "didn't": 'did not',
  "isn't": 'is not', "aren't": 'are not', "wasn't": 'was not', "weren't": 'were not', "can't": 'cannot', "won't": 'will not', "i'll": 'i will', "what's": 'what is', "where's": 'where is', "there's": 'there is' };
const NUM = { '1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine', '10': 'ten', '20': 'twenty', '30': 'thirty' };
export const words = t => String(t).toLowerCase().replace(/[’‘`]/g, "'").replace(/[^a-z0-9'&\s-]/g, ' ').split(/\s+/).filter(Boolean)
  .flatMap(w => (EXPAND[w] || NUM[w] || w).split(' '));

// Độ dài dãy con chung dài nhất và đánh dấu từ nào của bài làm nằm trong đó
function lcs(a, b) {
  const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) for (let j = n - 1; j >= 0; j--) d[i][j] = a[i] === b[j] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
  const keep = new Array(m).fill(false);
  for (let i = 0, j = 0; i < m && j < n;) { if (a[i] === b[j]) { keep[i] = true; i++; j++; } else if (d[i + 1][j] >= d[i][j + 1]) i++; else j++; }
  return { n: d[0][0], keep };
}
export function match(given, refs) {
  const g = words(given);
  let best = null;
  for (const r of refs) {
    const w = words(r), x = lcs(g, w);
    const score = (2 * x.n) / (g.length + w.length || 1);
    if (!best || score > best.score) best = { ref: r, score, hit: x.n, total: w.length, keep: x.keep, exact: x.n === w.length && g.length === w.length };
  }
  return best;
}

// Vòng ngẫu nhiên: 10 câu trộn từ mọi bài 'read'
function randomLesson(P) {
  const items = shuffle(P.lessons.filter(x => x.type === 'read').flatMap(x => x.items || [])).slice(0, 10);
  return { id: 'random', type: 'read', title: 'Ngẫu nhiên', chapter: { title: 'Ngẫu nhiên' }, items };
}

export default async function trans(view, [id]) {
  const P = await loadPath();
  const isRand = id === 'random';
  const l = isRand ? randomLesson(P) : P.lessonOf(id);
  if (isRand && !l.items.length) { view.innerHTML = '<a class="btn ghost" href="#/hub/read">← Đọc & dịch</a><p>Chưa có câu nào để luyện.</p>'; return; }
  if (!l || l.type !== 'read') { view.innerHTML = '<a class="btn ghost" href="#/hub/read">← Đọc & dịch</a><p>Không tìm thấy bài.</p>'; return; }
  const lang = () => store.get().prefs?.accent || 'en-GB';
  let i = 0, hints = 0, solved = false, did = 0, right = 0, run = 0, bestRun = 0;
  const log = []; // [{ vi, given, ok }]
  pullResults();

  const keyH = e => {
    if (e.altKey && !e.ctrlKey && e.key === 'Alt') { e.preventDefault(); reveal(); }
    else if (e.ctrlKey && e.altKey) { e.preventDefault(); reset(); }
  };
  document.addEventListener('keydown', keyH);

  function sideBox() {
    const q = (store.get().trq || []).filter(x => x.lesson === l.id);
    return `<div class="card"><h2 style="margin:0 0 8px">Lượt này.</h2>
        <div class="aio-stat"><div><b>${did}</b>Đã dịch</div><div><b>${right}</b>Đúng</div><div><b>🔥 ${run}</b>Đúng liền</div></div>
        ${log.length ? `<p class="eyebrow" style="margin-top:12px">Câu vừa dịch</p>${log.map(x => `<p class="small" style="margin:4px 0">${x.ok ? '✅' : x.ok === null ? '⏳' : '❌'} ${esc(x.vi)}</p>`).join('')}` : ''}</div>
      ${q.length ? `<div class="card"><p class="eyebrow">AI chấm (${q.filter(x => x.res).length}/${q.length})</p>${q.slice(0, 8).map(x => `<div class="small" style="margin:6px 0">
        ${x.res ? (x.res.correct ? '✅' : '❌') : '⏳'} <b>${esc(x.given)}</b>${x.res ? `<div class="muted">${esc(x.res.explain || '')}${x.res.fix ? `<br>→ ${esc(x.res.fix)}` : ''}</div>` : '<div class="muted">Chờ chấm (tối nay 22h)</div>'}</div>`).join('')}</div>` : ''}`;
  }

  function show() {
    if (i >= l.items.length) return finish();
    const it = l.items[i];
    hints = 0; solved = false;
    view.innerHTML = `<div class="aio-top"><a class="btn ghost" href="#/hub/read">← Đọc & dịch</a>
        <div class="aio-title"><span class="muted small">Luyện dịch từng câu ${isRand ? '/' : '·'} ${esc(l.chapter.title)}</span><b>${esc(l.title)}</b></div>
        <span class="badge">Câu ${i + 1}/${l.items.length}</span></div>
      <div class="aio-trans"><div>
        <div class="aio-src"><span class="muted small">⇄ Dịch sang tiếng Anh</span><p>${esc(it.vi)}</p></div>
        <textarea class="aio-tin" data-in placeholder="Gõ bản dịch tiếng Anh của anh" spellcheck="false"></textarea>
        <div class="aio-tbar"><button class="btn ghost" data-hint>💡 Gợi ý <span class="muted small">${hints}/2</span></button>
          <button class="btn ghost" data-show><kbd>Alt</kbd> Hiện đáp án</button><button class="btn ghost" data-reset><kbd>Ctrl</kbd><kbd>Alt</kbd> Làm lại</button>
          <span class="sp"></span><button class="btn" data-check><kbd>Enter</kbd> Kiểm tra ✓</button></div>
        <div data-hints></div><div data-fb></div></div>
        <div data-side>${sideBox()}</div></div>`;
    const inp = view.querySelector('[data-in]');
    inp.focus();
    inp.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); solved ? next() : check(); } };
    view.querySelector('[data-check]').onclick = () => (solved ? next() : check());
    view.querySelector('[data-hint]').onclick = hint;
    view.querySelector('[data-show]').onclick = reveal;
    view.querySelector('[data-reset]').onclick = reset;
  }

  function hint() {
    const it = l.items[i];
    if (hints >= 2) return;
    hints++;
    view.querySelector('[data-hint] span').textContent = `${hints}/2`;
    view.querySelector('[data-hints]').innerHTML = `<div class="aio-chips">${it.keys.map(([en, vi]) => `<span><b>${esc(en)}</b> – ${esc(vi)}</span>`).join('')}</div>
      ${hints >= 2 ? `<div class="aio-hint">Khung câu: <b>${esc(it.frame)}</b></div>` : ''}`;
  }

  function reset() { const inp = view.querySelector('[data-in]'); if (!inp) return; inp.value = ''; inp.readOnly = false; solved = false; view.querySelector('[data-fb]').innerHTML = ''; inp.focus(); }

  const refsHtml = it => `<details class="small" style="margin-top:8px"><summary>Các bản dịch được chấp nhận (${it.en.length})</summary>${it.en.map(e => `<div>• ${esc(e)}</div>`).join('')}</details>`;

  function record(ok, given) {
    did++;
    if (ok) { right++; run++; bestRun = Math.max(bestRun, run); } else if (ok === false) run = 0;
    log.unshift({ vi: l.items[i].vi, given, ok });
    store.logAttempt({ item: `${l.id}#${i}`, skill: 'R', type: 'R-trans', correct: !!ok, detail: ok ? '' : given });
    view.querySelector("[data-side]").innerHTML = sideBox();
  }

  function check() {
    const it = l.items[i], inp = view.querySelector('[data-in]'), given = inp.value.trim();
    if (!given) return;
    const m = match(given, it.en);
    const fb = view.querySelector('[data-fb]');
    if (m.exact) {
      solved = true; inp.readOnly = true;
      fb.innerHTML = `<div class="card aio-match"><p class="good-t"><b>Đúng rồi!</b> ${hints ? '(có dùng gợi ý)' : ''}</p><div class="aio-answer">${esc(m.ref)} <button class="say" data-say>🔊</button></div>${refsHtml(it)}</div>`;
      record(true, given);
      addXP(store, hints ? 1 : 3);
      say(m.ref, { lang: lang() });
      setNext();
    } else {
      const g = given.split(/\s+/);
      const gw = words(given);
      // gạch chân từ của bài làm không nằm trong phần khớp (so theo từ đã chuẩn hóa, ước lượng theo vị trí)
      const marked = gw.length === g.length ? g.map((w, k) => (m.keep[k] ? esc(w) : `<u>${esc(w)}</u>`)).join(' ') : esc(given);
      const pct = Math.round(m.score * 100);
      fb.innerHTML = `<div class="card aio-match"><p><b>${pct >= 80 ? 'Gần đúng' : 'Chưa khớp mẫu'}</b> · Khớp ${m.hit}/${m.total} từ</p>
        <div class="bar"><i style="width:${pct}%"></i></div>
        <p class="aio-diff">${marked}</p>
        <div class="row"><button class="btn" data-ai>Bản dịch của tôi cũng đúng!</button><button class="btn ghost" data-fix>Sửa lại</button></div></div>`;
      view.querySelector('[data-fix]').onclick = () => { fb.innerHTML = ''; inp.focus(); };
      view.querySelector('[data-ai]').onclick = () => askAI(it, given);
    }
    view.querySelector('[data-say]')?.addEventListener('click', () => { stop(); say(m.ref, { lang: lang() }); });
  }

  async function askAI(it, given) {
    const fb = view.querySelector('[data-fb]'), inp = view.querySelector('[data-in]');
    solved = true; inp.readOnly = true;
    fb.innerHTML = '<div class="card aio-ai"><p class="muted">Đang gửi cho AI chấm…</p></div>';
    let r = null;
    try { r = store.apiOn() ? await store.api({ action: 'aicheck', vi: it.vi, refs: it.en, given }) : null; } catch { r = null; }
    const entry = { id: r?.id || 'local' + Date.now(), lesson: l.id, vi: it.vi, given, ts: Date.now(), res: r?.result || null, sent: !!r };
    store.update(s => { s.trq = [entry, ...(s.trq || [])].slice(0, 80); });
    if (r?.result) {
      const x = r.result;
      fb.innerHTML = `<div class="card aio-ai"><p class="${x.correct ? 'good-t' : 'bad-t'}"><b>${x.correct ? 'Đúng' : 'Chưa đúng'}</b> · AI chấm</p>
        <p>${esc(x.explain || '')}</p>${x.fix ? `<p><b>Gợi ý sửa:</b> ${esc(x.fix)}</p>` : ''}
        <p class="small"><b>Đáp án:</b> ${esc(it.en[0])} <button class="say" data-say>🔊</button></p>${refsHtml(it)}</div>`;
      record(x.correct, given);
      if (x.correct) addXP(store, 3);
    } else {
      fb.innerHTML = `<div class="card aio-ai"><p><b>Đã ghi lại để AI chấm.</b> ${r ? 'Routine tối nay (22h) sẽ chấm, sáng mai xem kết quả ở cột bên phải.' : 'Chưa nối được máy chủ; câu được giữ trên máy và gửi lại lần sau.'}</p>
        <p class="small"><b>Đáp án mẫu:</b> ${esc(it.en[0])} <button class="say" data-say>🔊</button></p>${refsHtml(it)}</div>`;
      record(null, given);
      addXP(store, 1);
    }
    view.querySelector('[data-say]')?.addEventListener('click', () => { stop(); say(it.en[0], { lang: lang() }); });
    setNext();
  }

  function reveal() {
    const it = l.items[i];
    if (!view.querySelector('[data-in]') || solved) return;
    solved = true;
    const inp = view.querySelector('[data-in]'); inp.readOnly = true;
    view.querySelector('[data-fb]').innerHTML = `<div class="card aio-match"><p class="muted">Đáp án. Đọc to một lần rồi sang câu sau.</p><div class="aio-answer">${esc(it.en[0])} <button class="say" data-say>🔊</button></div>${refsHtml(it)}</div>`;
    view.querySelector('[data-say]').onclick = () => { stop(); say(it.en[0], { lang: lang() }); };
    record(false, inp.value.trim() || '(xem đáp án)');
    say(it.en[0], { lang: lang() });
    setNext();
  }

  function setNext() {
    const b = view.querySelector('[data-check]');
    b.innerHTML = `<kbd>Enter</kbd> ${i + 1 < l.items.length ? 'Câu tiếp →' : 'Xem kết quả'}`;
    b.focus();
  }
  function next() { stop(); i++; show(); }

  function finish() {
    const acc = did ? Math.round(right / did * 100) : 0;
    if (!isRand) saveLesson(store, l.id, acc);
    addXP(store, 5);
    const [nx] = isRand ? [] : nextLessons(store.get(), P.lessons);
    view.innerHTML = `<div class="card result-big ${acc >= 80 ? 'pass' : ''}"><h2>Xong bài dịch</h2><p class="meta">${esc(l.title)}</p>
      <div class="kpis"><div class="kpi"><b>${right}/${did}</b><span>Câu đúng</span></div><div class="kpi"><b>${bestRun}</b><span>Đúng liền dài nhất</span></div><div class="kpi"><b>${log.filter(x => x.ok === null).length}</b><span>Chờ AI chấm</span></div></div>
      <div class="row" style="justify-content:center;margin-top:12px">${nx ? `<a class="btn" href="${lessonHref(nx)}">Bài tiếp: ${esc(nx.title)} →</a>` : ''}<a class="btn ghost" href="#/trans/${l.id}" data-again>${isRand ? 'Vòng mới' : 'Làm lại'}</a><a class="btn ghost" href="#/hub/read">Đọc & dịch</a></div></div>`;
    view.querySelector('[data-again]').onclick = e => { e.preventDefault(); if (isRand) l.items = randomLesson(P).items; i = 0; did = right = run = 0; log.length = 0; show(); };
    if (acc >= 80) confetti(60);
  }

  // Lấy kết quả AI đã chấm (routine tối) và gửi lại các câu chưa gửi được
  async function pullResults() {
    if (!store.apiOn()) return;
    try {
      const unsent = (store.get().trq || []).filter(x => !x.sent);
      for (const x of unsent) {
        const it = P.lessonOf(x.lesson)?.items.find(t => t.vi === x.vi);
        const r = await store.api({ action: 'aicheck', vi: x.vi, refs: it?.en || [], given: x.given });
        store.update(s => { const y = (s.trq || []).find(z => z.id === x.id); if (y) Object.assign(y, { id: r.id, sent: true, res: r.result || null }); });
      }
      const { items } = await store.api({ action: 'aiq' });
      store.update(s => (s.trq || []).forEach(y => {
        const z = items.find(t => t.id === y.id);
        if (z && z.verdict) y.res = { correct: z.verdict === 'Đúng', explain: z.explain, fix: z.fix, by: z.by };
      }));
      const side = view.querySelector('[data-side]');
      if (side) side.innerHTML = sideBox();
    } catch { /* máy chủ chưa có lệnh mới hoặc mất mạng: bỏ qua */ }
  }


  show();
  return () => { document.removeEventListener('keydown', keyH); stop(); };
}
