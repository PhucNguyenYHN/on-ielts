// Ngữ pháp theo bước (hồ sơ CONFIG.aio), bài nằm trong lộ trình (#/gram/<mã bài>):
// 1 Giải thích (định nghĩa + quy tắc) → 2 Làm mẫu → 3 Luyện tập (6 câu cố định + 10 câu rút ngẫu nhiên từ kho l.bank; sai thì gợi ý, cho chọn lại) → 4 Lỗi hay gặp → 5 Kiểm tra cuối.
// Ba bậc thành thạo lưu ở state.gram2[mã] = { lv, best, days }: 1 Làm quen (xong luyện tập),
// 2 Đã nắm (kiểm tra cuối từ 80%), 3 Thuần thục (đạt từ 80% thêm một lần nữa vào ngày khác).
import * as store from '../store.js';
import { esc, shuffle, today } from '../util.js';
import { say, stop } from '../tts.js';
import { confetti } from '../fx.js';
import { loadPath, saveLesson, nextLessons, lessonHref } from '../path.js';
import { addXP } from '../xp.js';

export const LEVELS = ['Chưa học', 'Làm quen', 'Đã nắm', 'Thuần thục'];
const STEPS = ['Giải thích', 'Làm mẫu', 'Luyện tập', 'Lỗi hay gặp', 'Kiểm tra cuối'];
const norm = t => String(t).toLowerCase().replace(/[’‘`]/g, "'").replace(/[.?!,]+$/g, '').replace(/\s+/g, ' ').trim();
const lang = () => store.get().prefs?.accent || 'en-GB';
const sayBtn = t => `<button class="say" data-say="${esc(t)}">🔊</button>`;

export default async function gram(view, [id]) {
  const P = await loadPath();
  const l = P.lessonOf(id);
  if (!l || l.type !== 'grammar') { view.innerHTML = '<a class="btn ghost" href="#/path">← Lộ trình</a><p>Không tìm thấy bài.</p>'; return; }
  const g = () => store.get().gram2?.[l.id] || { lv: 0, best: 0, days: [] };
  let step = 0, quizKey = null;

  const setLv = lv => {
    const old = g().lv;
    if (lv <= old) return;
    store.update(s => { (s.gram2 ||= {})[l.id] = { ...g(), lv }; });
    addXP(store, 20 * (lv - old));
  };

  const sayH = e => { const b = e.target.closest('[data-say]'); if (b) { stop(); say(b.dataset.say, { lang: lang() }); } };
  view.addEventListener('click', sayH);

  function frame(body, nextLabel) {
    const lv = g().lv;
    view.innerHTML = `<div class="aio-top"><a class="btn ghost" href="#/path">← Lộ trình</a>
        <div class="aio-title"><span class="muted small">Ngữ pháp · ${esc(l.chapter.title)}</span><b>${esc(l.title)}</b></div>
        <span class="badge ${lv >= 2 ? 'done' : ''}">${LEVELS[lv]}</span></div>
      <div class="aio-gwrap"><div class="aio-steps">${STEPS.map((t, k) => `<button data-step="${k}" class="${k === step ? 'on' : ''} ${k < step ? 'past' : ''}"><b>${k < step ? '✓' : k + 1}</b>${t}</button>`).join('')}</div>
      <div><div data-body>${body}</div>
      ${nextLabel ? `<div class="row" style="justify-content:flex-end;margin-top:12px">${step ? '<button class="btn ghost" data-prev>Bước trước</button>' : ''}<button class="btn" data-next>${nextLabel} ↵</button></div>` : ''}</div></div>`;
    view.querySelector('[data-prev]')?.addEventListener('click', () => go(step - 1));
    view.querySelectorAll('[data-step]').forEach(b => { b.onclick = () => go(+b.dataset.step); });
    view.querySelector('[data-next]')?.addEventListener('click', () => go(step + 1));
  }

  const rulesHtml = () => l.rules.map(r => `<div class="aio-rule"><b>${esc(r.t)}</b><code>${esc(r.f)}</code>
    ${r.ex.map(([en, vi]) => `<div class="aio-ex"><span>${esc(en)} ${sayBtn(en)}</span><div class="muted small">${esc(vi)}</div></div>`).join('')}</div>`).join('');

  function go(k) {
    step = Math.max(0, Math.min(STEPS.length - 1, k));
    stop();
    if (quizKey) { document.removeEventListener('keydown', quizKey); quizKey = null; }
    if (step === 0) frame(`<div class="card"><p class="eyebrow">${esc(l.en)}</p><p>${esc(l.def)}</p></div><div class="card">${rulesHtml()}</div>`, 'Xem làm mẫu →');
    else if (step === 1) {
      const m = l.model;
      let ans = esc(m.answer);
      (m.hl || []).forEach(h => { ans = ans.replace(new RegExp(`\\b${h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`), `<mark>${esc(h)}</mark>`); });
      frame(`<div class="card"><p class="eyebrow">Đề bài</p><p><b>${esc(m.task)}</b></p>
        <p class="eyebrow">Lời giải từng bước</p><ol class="aio-model">${m.steps.map(t => `<li>${esc(t)}</li>`).join('')}</ol>
        <p class="eyebrow">Câu đích</p><div class="aio-answer">${ans} ${sayBtn(m.answer)}</div></div>`, 'Làm bài luyện tập →');
    } else if (step === 2) quiz([...l.practice, ...shuffle(l.bank || []).slice(0, 10)], true);
    else if (step === 3) frame(`<div class="card">${l.mistakes.map(m => `<div class="aio-mis"><div class="bad">✗ ${esc(m.bad)}</div><div class="good">✓ ${esc(m.good)} ${sayBtn(m.good)}</div><div class="muted small">${esc(m.why)}</div></div>`).join('')}</div>`, 'Làm kiểm tra cuối →');
    else quiz(l.check, false);
  }

  // Luyện tập: sai lần đầu thì hiện gợi ý + quy tắc, cho làm lại; sai lần hai thì hiện đáp án và lời giải.
  // Kiểm tra cuối: không gợi ý, chấm một lần, tính %.
  function quiz(items0, isPractice) {
    const items = isPractice ? items0 : shuffle(items0);
    let i = 0, right = 0, tries = 0, locked = false;
    const show = () => {
      const it = items[i];
      tries = 0; locked = false;
      const opts = it.o ? shuffle(it.o.map((t, k) => [t, k])) : null;
      frame(`<div class="aio-2col"><div class="card">
          <div class="row" style="justify-content:space-between"><span class="muted small">${isPractice ? 'Luyện tập' : 'Kiểm tra cuối'} · câu ${i + 1}/${items.length}</span><span class="badge">${right} đúng</span></div>
          <div class="bar"><i style="width:${i / items.length * 100}%"></i></div>
          <p class="aio-q">${esc(it.q)}</p>
          ${opts ? `<div class="aio-opts">${opts.map(([t, k], n) => `<button data-o="${k}"><kbd>${n + 1}</kbd>${esc(t)}</button>`).join('')}</div>`
            : `<div class="row"><input class="aio-in" data-in autocomplete="off" spellcheck="false" placeholder="Gõ đáp án rồi Enter"><button class="btn" data-ok>Kiểm tra</button></div>`}
          <div data-fb></div></div>
        ${isPractice ? `<details class="card aio-side" open><summary><b>Quy tắc</b></summary>${l.rules.map(r => `<p class="small"><b>${esc(r.t)}</b><br><code>${esc(r.f)}</code></p>`).join('')}</details>` : ''}</div>`);
      const fb = h => { view.querySelector('[data-fb]').innerHTML = h; };
      const done = ok => {
        locked = true;
        if (ok) { right++; addXP(store, 1); }
        view.querySelector('[data-fb]').insertAdjacentHTML('beforeend', `<button class="btn block" data-go>${i + 1 < items.length ? 'Câu tiếp (Enter)' : 'Xem kết quả (Enter)'}</button>`);
        view.querySelector('[data-go]').onclick = nextQ;
        view.querySelector('[data-go]').focus();
      };
      const answer = (ok, given) => {
        if (locked) return;
        tries++;
        const correctText = it.o ? it.o[it.a] : it.a[0];
        if (ok) { fb(`<p class="good-t"><b>Đúng rồi!</b> ${esc(it.why)}</p>`); return done(tries === 1); }
        if (isPractice && tries === 1) { fb(`<p class="bad-t"><b>Chưa đúng.</b> Xem gợi ý rồi làm lại nhé.</p><div class="aio-hint">💡 ${esc(it.hint || 'Đọc lại quy tắc bên cạnh.')}</div>`); return; }
        fb(`<p class="bad-t"><b>Chưa đúng.</b> Đáp án: <b>${esc(correctText)}</b></p><p class="small">${esc(it.why)}</p>`);
        store.logAttempt({ item: `${l.id}#${items0.indexOf(it)}`, skill: 'G', type: 'G2', correct: false, detail: String(given) });
        done(false);
      };
      if (opts) view.querySelectorAll('[data-o]').forEach(b => { b.onclick = () => {
        if (locked) return;
        const ok = +b.dataset.o === it.a;
        b.classList.add(ok ? 'ok' : 'bad');
        if (ok || !isPractice || tries >= 1) view.querySelector(`[data-o="${it.a}"]`).classList.add('ok');
        answer(ok, it.o[+b.dataset.o]);
      }; });
      else {
        const inp = view.querySelector('[data-in]');
        const check = () => { if (!locked && inp.value.trim()) answer(it.a.some(a => norm(a) === norm(inp.value)), inp.value); };
        view.querySelector('[data-ok]').onclick = check;
        inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); check(); } };
        inp.focus();
      }
    };
    const nextQ = () => { i++; if (i < items.length) show(); else result(); };
    const keyH = e => {
      if (e.target.matches('input')) return;
      if (e.key === 'Enter' && locked) { e.preventDefault(); nextQ(); }
      else if (/^[1-9]$/.test(e.key) && !locked) view.querySelectorAll('[data-o]')[+e.key - 1]?.click();
    };
    document.addEventListener('keydown', keyH);
    quizKey = keyH;

    const result = () => {
      document.removeEventListener('keydown', keyH);
      const pct = Math.round(right / items.length * 100);
      let msg;
      if (isPractice) { setLv(1); msg = `Xong luyện tập: ${right}/${items.length} câu đúng ngay. Bài đạt bậc <b>Làm quen</b>.`; }
      else {
        const prev = g(), d = today();
        const pass = pct >= 80;
        const days = pass && !prev.days.includes(d) ? [...prev.days, d] : prev.days;
        store.update(s => { (s.gram2 ||= {})[l.id] = { ...prev, best: Math.max(prev.best, pct), days }; });
        store.logAttempt({ item: l.id, skill: 'G', type: 'G2-check', correct: pass });
        if (pass) { setLv(days.length >= 2 ? 3 : 2); saveLesson(store, l.id, pct); }
        msg = pass ? (g().lv >= 3 ? 'Đạt bậc <b>Thuần thục</b> 🎉' : 'Đạt bậc <b>Đã nắm</b>. Làm lại kiểm tra cuối vào một ngày khác để lên <b>Thuần thục</b>.')
          : 'Chưa đạt 80%. Xem lại phần Lỗi hay gặp rồi làm lại.';
      }
      const [nx] = nextLessons(store.get(), P.lessons);
      frame(`<div class="card result-big ${pct >= 80 ? 'pass' : ''}"><h2>${isPractice ? 'Xong luyện tập' : `Kiểm tra cuối: ${pct}%`}</h2><p class="meta">${msg}</p>
        <div class="aio-levels">${LEVELS.slice(1).map((t, k) => `<span class="${g().lv > k ? 'on' : ''}">${t}</span>`).join('')}</div>
        <div class="row" style="justify-content:center;margin-top:10px">
          ${isPractice ? '<button class="btn" data-to="3">Xem lỗi hay gặp →</button>' : pct >= 80 && nx ? `<a class="btn" href="${lessonHref(nx)}">Bài tiếp: ${esc(nx.title)} →</a>` : '<button class="btn" data-to="4">Làm lại</button>'}
          <a class="btn ghost" href="#/path">Về Lộ trình</a></div></div>`);
      view.querySelector('[data-to]')?.addEventListener('click', e => go(+e.target.dataset.to));
      if (pct >= 80) confetti(isPractice ? 30 : 80);
    };
    show();
  }

  // Đã học rồi thì vào thẳng kiểm tra cuối được qua thanh bước; lần đầu bắt đầu ở Giải thích
  go(0);
  return () => { stop(); view.removeEventListener('click', sayH); if (quizKey) document.removeEventListener('keydown', quizKey); };
}
