// Flashcard 4 mức (hồ sơ CONFIG.aio). #/flash: ôn thẻ đến hạn; #/flash/<bài>: nạp nhanh các từ của một bài.
// Trong phiên: Quên gặp lại sau 1 phút, Mơ hồ sau 5 phút, Đã nhớ sau 10 phút (thẻ mới); Quá dễ là xong.
// Thẻ đã ôn lâu (đang trong lịch) chấm Đã nhớ là xong luôn. Hết phiên, mỗi thẻ được ghi một lần vào lịch ôn.
import * as store from '../store.js';
import { esc, shuffle, mmss } from '../util.js';
import { say, stop } from '../tts.js';
import { review, known, dueIds } from '../srs.js';
import { confetti } from '../fx.js';
import { addXP } from '../xp.js';
import { loadPath, saveLesson } from '../path.js';

const GRADES = [['Quên rồi', '1 phút', 60e3], ['Mơ hồ', '5 phút', 300e3], ['Đã nhớ', '10 phút', 600e3], ['Quá dễ', 'Đã biết', 0]];

export default async function flash(view, [id]) {
  const P = await loadPath();
  const lesson = id ? P.lessonOf(id) : null;
  const s0 = store.get();
  const words = lesson ? lesson.words.filter(w => P.byW[w]) : shuffle(dueIds(s0.srs).filter(w => P.byW[w])).slice(0, 40);
  const lang = () => store.get().prefs?.accent || 'en-GB';
  const back = lesson ? `#/path/w/${lesson.id}` : '#/';
  if (!words.length) {
    view.innerHTML = `<a class="btn ghost" href="${back}">← Quay lại</a><div class="card result-big"><h3>Không còn thẻ đến hạn 🎉</h3>
      <p class="meta">Thẻ đã học sẽ quay lại đúng ngày cần ôn.</p><a class="btn" href="#/path">Về Lộ trình</a></div>`;
    return;
  }
  // q: { w, at (thời điểm được hiện lại), seen, worst (mức thấp nhất trong phiên), good (số lần Đã nhớ) }
  const q = words.map(w => ({ w, at: 0, seen: 0, worst: 9, good: 0, mature: (s0.srs[w]?.ivl || 0) >= 1 }));
  const doneCards = [];
  let flipped = false, vi2en = false, loaded = 0, repeats = 0, waitT = 0;

  const keyH = e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === ' ') { e.preventDefault(); flip(); }
    else if (flipped && /^[1-4]$/.test(e.key)) grade(+e.key - 1);
  };
  document.addEventListener('keydown', keyH);

  function current() {
    const now = Date.now();
    q.sort((a, b) => a.at - b.at);
    return q[0] && q[0].at <= now ? q[0] : null;
  }

  function show() {
    clearInterval(waitT);
    if (!q.length) return finish();
    const c = current();
    if (!c) return waiting();
    flipped = false;
    const v = P.byW[c.w];
    view.innerHTML = `<div class="aio-top"><a class="btn ghost" href="${back}">← ${lesson ? esc(lesson.title) : 'Hôm nay'}</a>
        <div class="aio-title"><span class="muted small">${lesson ? 'Nạp nhanh' : 'Ôn thẻ đến hạn'}</span><b>Flashcard</b></div>
        <span class="badge">Đã nạp ${loaded} · lặp ${repeats}</span><button class="btn ghost" data-end>⚑ Kết thúc</button></div>
      <div class="bar"><i style="width:${doneCards.length / words.length * 100}%"></i></div>
      <div class="card flash aio-card" data-card>
        ${vi2en ? `<div class="vn">${esc(v.vn)}</div>` : `<div class="word">${esc(v.w)}</div>`}
        <div class="aio-back" hidden>
          ${vi2en ? `<div class="word">${esc(v.w)}</div>` : `<div class="vn">${esc(v.vn)}</div>`}
          <div class="pos">${esc(v.p || '')} ${v.i ? `· /${esc(v.i.split(' · ')[0])}/` : ''} <button class="say" data-say>🔊</button></div>
          ${v.en ? `<p class="small"><span class="badge">EN</span> ${esc(v.en)}</p>` : ''}
          ${v.ex ? `<div class="aio-ex"><b>${esc(v.ex)}</b>${v.exvn ? `<div class="muted small">${esc(v.exvn)}</div>` : ''}</div>` : ''}
        </div>
        <p class="muted small" data-hint>Nhấn để xem nghĩa (Space)</p>
        <label class="aio-sw" style="justify-content:center"><input type="checkbox" data-dir ${vi2en ? 'checked' : ''}> Việt → Anh</label>
      </div>
      <div class="aio-grades" hidden>${GRADES.map(([n, t], k) => `<button data-g="${k}" class="g${k}"><kbd>${k + 1}</kbd><b>${n}</b><small>${c.mature && k === 2 ? 'Xong' : t}</small></button>`).join('')}</div>
      <button class="btn ghost block" data-skip>Bỏ qua từ này</button>`;
    if (!vi2en) say(v.w, { lang: lang() });
    view.querySelector('[data-card]').onclick = e => { if (!e.target.closest('[data-dir],[data-say]')) flip(); };
    view.querySelector('[data-say]').onclick = () => { stop(); say(v.w, { lang: lang() }); };
    view.querySelector('[data-dir]').onchange = e => { vi2en = e.target.checked; show(); };
    view.querySelectorAll('[data-g]').forEach(b => { b.onclick = () => grade(+b.dataset.g); });
    view.querySelector('[data-skip]').onclick = () => { q.splice(q.indexOf(c), 1); show(); };
    view.querySelector('[data-end]').onclick = finish;
  }

  function flip() {
    if (!view.querySelector('.aio-back')) return;
    flipped = !flipped;
    view.querySelector('.aio-back').hidden = !flipped;
    view.querySelector('.aio-grades').hidden = !flipped;
    view.querySelector('[data-hint]').textContent = flipped ? 'Lật lại thẻ (Space) · chấm bằng phím 1–4' : 'Nhấn để xem nghĩa (Space)';
    if (flipped && vi2en) say(P.byW[current()?.w || q[0].w].w, { lang: lang() });
  }

  function grade(g) {
    const c = current();
    if (!c) return;
    if (!c.seen) loaded++; else repeats++;
    c.seen++;
    c.worst = Math.min(c.worst, g);
    if (g === 2) c.good++;
    const graduate = g === 3 || (g === 2 && (c.mature || c.good >= 2));
    if (graduate) { q.splice(q.indexOf(c), 1); doneCards.push(c); commit(c); }
    else c.at = Date.now() + GRADES[g][2];
    show();
  }

  // Ghi một lần vào lịch ôn: Quá dễ → khoảng dài; có lúc Quên → ghi lần quên rồi hẹn mai; Mơ hồ → Khó; còn lại → Nhớ
  function commit(c) {
    store.update(s => {
      const card = s.srs[c.w];
      s.srs[c.w] = c.worst === 3 ? known(card) : c.worst === 0 ? review(review(card, 0), 1) : review(card, c.worst === 1 ? 1 : 2);
    });
    store.logAttempt({ item: c.w, skill: 'V', type: 'V-flash', correct: c.worst >= 2 });
    addXP(store, 1);
  }

  function waiting() {
    const nx = q.reduce((a, b) => a.at < b.at ? a : b);
    view.innerHTML = `<div class="card result-big"><h3>Đang chờ thẻ quay lại ⏳</h3>
      <p class="meta">Thẻ <b>${esc(nx.w)}</b> sẽ hiện lại sau <b data-left></b>. Có thể ôn ngay hoặc kết thúc phiên.</p>
      <div class="row" style="justify-content:center"><button class="btn" data-now>Ôn ngay</button><button class="btn ghost" data-end>Kết thúc</button></div></div>`;
    const tick = () => { const l = view.querySelector('[data-left]'); if (!l) return; const left = (nx.at - Date.now()) / 1000; if (left <= 0) show(); else l.textContent = mmss(left); };
    tick(); waitT = setInterval(tick, 1000);
    view.querySelector('[data-now]').onclick = () => { nx.at = 0; show(); };
    view.querySelector('[data-end]').onclick = finish;
  }

  // Kết thúc: thẻ đã thấy mà chưa xong vẫn được ghi theo mức thấp nhất đã chấm
  function finish() {
    clearInterval(waitT);
    q.filter(c => c.seen).forEach(c => { doneCards.push(c); commit(c); });
    q.length = 0;
    const nice = doneCards.filter(c => c.worst >= 2).length;
    if (lesson && lesson.words.every(w => store.get().srs[w])) saveLesson(store, lesson.id, doneCards.length ? Math.round(nice / doneCards.length * 100) : 100);
    view.innerHTML = `<div class="card result-big ${doneCards.length ? 'pass' : ''}"><h2>Xong phiên flashcard</h2>
      <div class="kpis"><div class="kpi"><b>${doneCards.length}</b><span>Thẻ đã ghi vào lịch ôn</span></div><div class="kpi"><b>${nice}</b><span>Nhớ ngay</span></div><div class="kpi"><b>${repeats}</b><span>Lượt lặp</span></div></div>
      <div class="row" style="justify-content:center;margin-top:10px"><a class="btn" href="#/path">Về Lộ trình</a><a class="btn ghost" href="#/">Về Hôm nay</a></div></div>`;
    if (doneCards.length) confetti(50);
  }

  show();
  return () => { document.removeEventListener('keydown', keyH); clearInterval(waitT); stop(); };
}
