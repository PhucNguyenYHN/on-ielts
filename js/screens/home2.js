// Màn Hôm nay cho hồ sơ học theo lộ trình (CONFIG.aio): điểm danh tuần, kế hoạch hôm nay lấy từ lộ trình,
// thẻ ôn đến hạn, và khối tóm tắt lộ trình.
import * as store from '../store.js';
import { CONFIG } from '../config.js';
import { esc, streak, today } from '../util.js';
import { dueIds, learnedCount } from '../srs.js';
import { icon } from '../icons.js';
import { ring } from '../fx.js';
import { loadPath, lessonMins, nextLessons, summary, DAILY_MINUTES } from '../path.js';
import { lessonHref } from './path.js';

export default async function home2(view) {
  const P = await loadPath();
  const s = store.get();
  const mins = Math.round(s.days[today()] || 0);
  const st = streak(s.days);
  const due = dueIds(s.srs).filter(w => P.byW[w]).length;
  const sm = summary(s, P);
  const doneToday = Object.values(s.path || {}).filter(p => today(new Date(p.ts)) === today()).length;

  // Kế hoạch: 2 bài kế tiếp của lộ trình (trừ đi số bài đã học hôm nay), ôn thẻ, luyện nói
  const plan = [];
  nextLessons(s, P.lessons, Math.max(1, 3 - doneToday)).forEach((l, k) => plan.push({
    skill: l.type === 'words' ? 'vocab' : 'listen', href: lessonHref(l), k: l.type === 'words' ? 'Từ vựng' : 'Gõ câu',
    title: esc(l.title), meta: esc(l.chapter.title), mins: lessonMins(l), next: k === 0, done: false,
  }));
  Object.entries(s.path || {}).filter(([, p]) => today(new Date(p.ts)) === today()).forEach(([id]) => {
    const l = P.lessonOf(id);
    if (l) plan.push({ skill: l.type === 'words' ? 'vocab' : 'listen', href: lessonHref(l), k: l.type === 'words' ? 'Từ vựng' : 'Gõ câu', title: esc(l.title), meta: 'Đã học hôm nay', mins: lessonMins(l), done: true });
  });
  const reviewedToday = Object.values(s.srs).some(c => c.last && today(new Date(c.last)) === today());
  if (due || reviewedToday) plan.push({ skill: 'vocab', href: '#/flash', k: 'Ôn thẻ', title: 'Ôn thẻ đến hạn', meta: due ? `${due} thẻ` : 'Không còn thẻ đến hạn', mins: 5, done: !due });
  plan.push({ skill: 'speak', href: '#/speak/part1/0', k: 'Nói', title: 'Luyện trò chuyện', meta: 'Tự giới thiệu, công việc, hội thảo', mins: 5, done: (s.attempts || []).some(a => a.k === 'S' && today(new Date(a.ts)) === today()) });
  plan.sort((a, b) => a.done - b.done);
  const doneN = plan.filter(x => x.done).length;

  const mon = new Date(); mon.setHours(0, 0, 0, 0); mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7));
  const DAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
  const dayOf = k => { const d = new Date(mon); d.setDate(mon.getDate() + k); return d; };
  const studied = d => (s.days[today(d)] || 0) >= 1;
  const week = DAYS.map((lb, k) => { const d = dayOf(k), on = studied(d); return `<div class="d ${on ? 'on' : ''} ${today(d) === today() ? 'now' : ''}">${lb}<i>${on ? '✓' : d.getDate()}</i></div>`; }).join('');
  const weekDays = DAYS.filter((_, k) => studied(dayOf(k))).length;
  const [next] = nextLessons(s, P.lessons);

  view.innerHTML = `
    <div class="greet"><img src="icons/icon-180.png?v=1" alt=""><div><h1>Chào ${esc(CONFIG.learner)}, học tiếp nhé.</h1>
      <div class="meta">${st ? `${st} ngày liền 🔥` : 'Bắt đầu chuỗi ngày học từ hôm nay'} · tuần này ${weekDays}/7 ngày</div></div></div>
    <div class="section"><div class="plan-head"><div><p class="eyebrow">Điểm danh</p><h2>Tuần này</h2></div><span class="badge">${mins}/${DAILY_MINUTES} phút</span></div>
      <div class="week">${week}</div></div>

    <div class="card">
      <div class="plan-head"><div><p class="eyebrow">Kế hoạch hôm nay</p><h2>Hôm nay học gì?</h2></div>
        <span class="donering">${ring(plan.length ? doneN / plan.length : 0, { size: 58, stroke: 6, label: `${doneN}/${plan.length}` })}</span></div>
      ${plan.map(x => `<a class="card task ${x.done ? 'done' : ''}" data-skill="${x.skill}" href="${x.href}">
        <span class="chip">${x.done ? '✓' : icon(x.skill === 'vocab' ? 'cards' : x.skill === 'speak' ? 'mic' : 'pen', 22)}</span>
        <span class="body"><span class="muted small">${x.k}</span><h3>${x.title} ${x.next ? '<span class="badge warn">Tiếp theo</span>' : ''}</h3><div class="meta">${x.meta} · ~${x.mins} phút</div></span>
        <span class="go">${icon('arrow', 18)}</span></a>`).join('')}
      <div class="bar" title="Phút học hôm nay"><i style="width:${Math.min(100, mins / DAILY_MINUTES * 100)}%"></i></div>
      <p class="muted small" style="margin:0">Hôm nay ${mins}/${DAILY_MINUTES} phút</p>
    </div>

    <a class="card" href="#/path" data-skill="test" style="display:block">
      <p class="eyebrow">Lộ trình · ${esc(P.path.level)}</p>
      <div class="row" style="align-items:flex-end;gap:10px"><b class="aio-big">${sm.pct}%</b><span class="meta">chặng đường hoàn thành ${esc(P.path.level)}</span></div>
      <div class="bar"><i style="width:${sm.pct}%"></i></div>
      <div class="kpis" style="margin:0"><div class="kpi"><b>${sm.done}/${sm.total}</b><span>Bài đã học</span></div><div class="kpi"><b>${learnedCount(s.srs)}</b><span>Từ đã thuộc</span></div></div>
      ${next ? `<p class="meta" style="margin:8px 0 0">Chương ${next.ci + 1}: ${esc(next.chapter.title)}</p>` : ''}
    </a>`;
}
