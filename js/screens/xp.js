// Bảng XP (hồ sơ CONFIG.aio): cấp hiện tại, chuỗi ngày, XP 14 ngày gần nhất và bảng tính XP.
import * as store from '../store.js';
import { esc, streak, today } from '../util.js';
import { RULES, levelOf, levelStart, xpMonth, xpToday } from '../xp.js';

export default function xpScreen(view) {
  const s = store.get();
  const xt = s.xp?.total || 0, lv = levelOf(xt), st = streak(s.days);
  const days = [...Array(14)].map((_, k) => { const d = new Date(); d.setDate(d.getDate() - 13 + k); const id = today(d); return [d.getDate(), s.xp?.days?.[id] || 0, id === today()]; });
  const max = Math.max(10, ...days.map(d => d[1]));
  view.innerHTML = `<a class="btn ghost" href="#/">← Hôm nay</a>
    <div class="card"><p class="eyebrow">Cấp độ</p>
      <div class="row" style="align-items:flex-end;gap:12px"><b class="aio-big">Cấp ${lv.level}</b><span class="meta">${xt} XP · còn ${lv.left} XP lên cấp ${lv.level + 1}</span></div>
      <div class="bar"><i style="width:${(xt - lv.from) / (lv.to - lv.from) * 100}%"></i></div>
      <div class="kpis" style="margin:0"><div class="kpi"><b>+${xpToday(s)}</b><span>Hôm nay</span></div><div class="kpi"><b>${xpMonth(s)}</b><span>Tháng này</span></div><div class="kpi"><b>${st} 🔥</b><span>Ngày liền</span></div></div></div>
    <div class="card"><p class="eyebrow">14 ngày gần nhất</p>
      <div class="aio-bars">${days.map(([d, n, now]) => `<div class="${now ? 'now' : ''}" title="${n} XP"><i style="height:${n / max * 100}%"></i><span>${d}</span></div>`).join('')}</div></div>
    <div class="card"><p class="eyebrow">XP tính thế nào</p>
      <table class="aio-table">${RULES.map(([t, n]) => `<tr><td>${esc(t)}</td><td><b>+${n}</b></td></tr>`).join('')}</table>
      <p class="muted small">Ngưỡng cấp: ${[2, 3, 4, 5, 6, 8, 10].map(k => `cấp ${k} = ${levelStart(k)}`).join(' · ')} XP. Chuỗi ngày tính khi học từ 1 phút trong ngày.</p></div>`;
}
