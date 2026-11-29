// Kiểm tra lên cấp (hồ sơ CONFIG.aio): #/lvtest. 20 câu trộn từ toàn bộ lộ trình cấp hiện tại:
// 6 nghĩa từ, 6 ngữ pháp (lấy từ phần kiểm tra cuối các bài), 4 nghe chọn câu, 4 dịch Việt → Anh.
// Đạt từ 80% thì ghi state.lvtest[cấp] = { pct, ts } và gợi ý lên cấp trong Cài đặt.
import * as store from '../store.js';
import { esc, shuffle } from '../util.js';
import { say, stop } from '../tts.js';
import { confetti } from '../fx.js';
import { loadPath, setLevel } from '../path.js';
import { addXP } from '../xp.js';
import { match } from './trans.js';

export default async function lvtest(view) {
  const P = await loadPath();
  const lang = () => store.get().prefs?.accent || 'en-GB';
  const lvl = P.path.level;
  const words = shuffle([...new Set(P.lessons.filter(l => l.type === 'words').flatMap(l => l.words))].filter(w => P.byW[w]?.vn));
  const gram = shuffle(P.lessons.filter(l => l.type === 'grammar').flatMap(l => [...l.check, ...(l.bank || [])]));
  const sents = shuffle(P.lessons.filter(l => l.type === 'type').flatMap(l => l.items.filter(x => x.k === 's')));
  const reads = shuffle(P.lessons.filter(l => l.type === 'read').flatMap(l => l.items));

  const Q = [];
  words.slice(0, 6).forEach(w => {
    const wrong = shuffle(words.filter(x => x !== w)).slice(0, 3).map(x => P.byW[x].vn);
    const o = shuffle([P.byW[w].vn, ...wrong]);
    Q.push({ k: 'Từ vựng', q: `“${w}” nghĩa là gì?`, o, a: o.indexOf(P.byW[w].vn) });
  });
  gram.slice(0, 6).forEach(g => Q.push(g.o ? { k: 'Ngữ pháp', q: g.q, o: g.o, a: g.a } : { k: 'Ngữ pháp', q: g.q, text: g.a }));
  sents.slice(0, 4).forEach(sn => {
    const o = shuffle([sn.en, ...shuffle(sents.filter(x => x !== sn)).slice(0, 2).map(x => x.en)]);
    Q.push({ k: 'Nghe', q: 'Nghe rồi chọn câu anh nghe được.', play: sn.en, o, a: o.indexOf(sn.en) });
  });
  reads.slice(0, 4).forEach(r => Q.push({ k: 'Dịch', q: `Dịch sang tiếng Anh: “${r.vi}”`, refs: r.en }));
  const norm = t => String(t).toLowerCase().replace(/[’‘]/g, "'").replace(/[.?!,]+$/g, '').replace(/\s+/g, ' ').trim();

  let i = 0, right = 0;
  const by = {};
  const start = () => {
    view.innerHTML = `<div class="aio-hub-head"><p class="eyebrow">Lộ trình ${esc(lvl)}</p><h1>Kiểm tra lên cấp.</h1>
      <p>${Q.length} câu trộn từ toàn bộ lộ trình ${esc(lvl)}: nghĩa từ, ngữ pháp, nghe, dịch. Không có gợi ý. Đạt từ 80% là xong cấp ${esc(lvl)}.</p>
      <div class="row" style="margin-top:12px"><button class="btn" data-go>Bắt đầu</button><a class="btn ghost" href="#/path">Để sau</a></div></div>
      ${store.get().lvtest?.[lvl] ? `<div class="card"><p>Lần làm gần nhất: <b>${store.get().lvtest[lvl].pct}%</b></p></div>` : ''}`;
    view.querySelector('[data-go]').onclick = show;
  };

  function show() {
    if (i >= Q.length) return result();
    const q = Q[i];
    view.innerHTML = `<div class="aio-top"><a class="btn ghost" href="#/path">← Lộ trình</a>
        <div class="aio-title"><span class="muted small">Kiểm tra lên cấp · ${esc(lvl)}</span><b>Câu ${i + 1}/${Q.length}</b></div><span class="badge">${esc(q.k)}</span></div>
      <div class="card"><div class="bar"><i style="width:${i / Q.length * 100}%"></i></div>
        <p class="aio-q">${esc(q.q)}</p>
        ${q.play ? '<button class="btn ghost" data-play>🔊 Nghe (bấm để nghe lại)</button>' : ''}
        ${q.o ? `<div class="aio-opts">${q.o.map((t, k) => `<button data-o="${k}"><kbd>${k + 1}</kbd>${esc(t)}</button>`).join('')}</div>`
          : `<div class="row"><input class="aio-in" data-in autocomplete="off" spellcheck="false" placeholder="Gõ câu trả lời rồi Enter" style="flex:1"><button class="btn" data-ok>Trả lời</button></div>`}</div>`;
    const done = ok => {
      if (ok) right++;
      by[q.k] = by[q.k] || [0, 0]; by[q.k][1]++; if (ok) by[q.k][0]++;
      store.logAttempt({ item: `lvtest:${lvl}#${i}`, skill: q.k === 'Nghe' ? 'L' : q.k === 'Dịch' ? 'R' : q.k === 'Từ vựng' ? 'V' : 'G', type: 'LVT', correct: ok });
      i++; stop(); show();
    };
    if (q.play) { const p = () => { stop(); say(q.play, { lang: lang() }); }; view.querySelector('[data-play]').onclick = p; p(); }
    if (q.o) view.querySelectorAll('[data-o]').forEach(b => { b.onclick = () => done(+b.dataset.o === q.a); });
    else {
      const inp = view.querySelector('[data-in]');
      const ans = () => { const v = inp.value.trim(); if (!v) return; done(q.refs ? match(v, q.refs).score >= 0.9 : q.text.some(a => norm(a) === norm(v))); };
      view.querySelector('[data-ok]').onclick = ans;
      inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ans(); } };
      inp.focus();
    }
  }

  const keyH = e => {
    if (e.target.matches?.('input') || !/^[1-4]$/.test(e.key)) return;
    view.querySelectorAll('[data-o]')[+e.key - 1]?.click();
  };
  document.addEventListener('keydown', keyH);

  function result() {
    const pct = Math.round(right / Q.length * 100), pass = pct >= 80;
    store.update(s => { (s.lvtest ||= {})[lvl] = { pct: Math.max(pct, s.lvtest[lvl]?.pct || 0), ts: Date.now(), pass: pass || !!s.lvtest[lvl]?.pass }; });
    if (pass) addXP(store, 50);
    const next = P.path.levels.includes(lvl) ? P.path.levels[P.path.levels.indexOf(lvl) + 1] : null;
    view.innerHTML = `<div class="card result-big ${pass ? 'pass' : ''}"><h2>${pass ? `Đạt cấp ${esc(lvl)} 🎉` : 'Chưa đạt lần này'}</h2><p class="meta">${right}/${Q.length} câu đúng · ${pct}%</p>
      <div class="kpis">${Object.entries(by).map(([k, [a, b]]) => `<div class="kpi"><b>${a}/${b}</b><span>${esc(k)}</span></div>`).join('')}</div>
      <p class="meta">${pass ? (next ? `Anh có thể chuyển sang lộ trình ${esc(next)}.` : '') : 'Ôn lại phần có điểm thấp rồi làm lại. Cần từ 80%.'}</p>
      <div class="row" style="justify-content:center;margin-top:10px"><a class="btn" href="#/path">Về Lộ trình</a>${pass && next && P.levels.includes(next) ? `<a class="btn ghost" href="#/path" data-up="${next}">Học lộ trình ${next} →</a>` : pass ? '<a class="btn ghost" href="#/settings">Cài đặt trình độ</a>' : '<a class="btn ghost" href="#/lvtest" data-again>Làm lại</a>'}</div></div>`;
    view.querySelector('[data-again]')?.addEventListener('click', e => { e.preventDefault(); location.reload(); });
    view.querySelector('[data-up]')?.addEventListener('click', e => setLevel(e.currentTarget.dataset.up));
    if (pass) confetti(120);
  }

  start();
  return () => { document.removeEventListener('keydown', keyH); stop(); };
}
