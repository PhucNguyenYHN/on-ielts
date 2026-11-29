// Màn Hôm nay cho hồ sơ học theo lộ trình (CONFIG.aio): điểm danh tuần, kế hoạch hôm nay lấy từ lộ trình,
// thẻ ôn đến hạn, và khối tóm tắt lộ trình.
import * as store from '../store.js';
import { CONFIG } from '../config.js';
import { esc, streak, today } from '../util.js';
import { dueIds, learnedCount } from '../srs.js';
import { icon } from '../icons.js';
import { ring } from '../fx.js';
import { loadPath, lessonMins, nextLessons, summary, DAILY_MINUTES, KINDS } from '../path.js';
import { lessonHref } from './path.js';
import { levelOf, xpMonth, xpToday } from '../xp.js';
import { mascot } from '../motion.js';

// Ngọn lửa chuỗi ngày: to dần theo chuỗi, từ 14 ngày có tia lửa, chuỗi 0 thì xám và đứng yên.
function flame(n) {
  const size = n >= 7 ? 'l' : n >= 3 ? 'm' : 's';
  const sparks = n >= 14 ? [0, 1, 2].map(i => `<i class="spark" style="--s:${i}"></i>`).join('') : '';
  return `<span class="flame ${size} ${n ? '' : 'off'}" aria-hidden="true"><svg viewBox="0 0 24 24">
    <path class="f-out" d="M12 1C13 6 20 9 20 16A8 8 0 0 1 4 16C4 12 7 10 8 6C10 8 10.5 9 11 9C11.5 6 11 4 12 1z" fill="#f97316"/>
    <path class="f-in" d="M12 10C12.5 13 16 14 16 17.5A4 4 0 0 1 8 17.5C8 15.5 9.5 15 10 12.5C11 13.5 11.3 13.5 11.5 13.5C11.7 12 11.5 11 12 10z" fill="#fde047"/></svg>${sparks}</span>`;
}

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
    skill: KINDS[l.type][1], href: lessonHref(l), k: KINDS[l.type][0],
    title: esc(l.title), meta: esc(l.chapter.title), mins: lessonMins(l), next: k === 0, done: false,
  }));
  Object.entries(s.path || {}).filter(([, p]) => today(new Date(p.ts)) === today()).forEach(([id]) => {
    const l = P.lessonOf(id);
    if (l) plan.push({ skill: KINDS[l.type][1], href: lessonHref(l), k: KINDS[l.type][0], title: esc(l.title), meta: 'Đã học hôm nay', mins: lessonMins(l), done: true });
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
  // dấu ✓ hôm nay chỉ "đóng dấu" một lần mỗi ngày (nhớ trong localStorage)
  const stampKey = `stamp:${CONFIG.learner}`;
  const stampNow = studied(new Date()) && localStorage.getItem(stampKey) !== today();
  if (stampNow) localStorage.setItem(stampKey, today());
  const week = DAYS.map((lb, k) => { const d = dayOf(k), on = studied(d), now = today(d) === today(); return `<div class="d ${on ? 'on' : ''} ${now ? 'now' : ''} ${now && stampNow ? 'stamp' : ''}">${lb}<i>${on ? '✓' : d.getDate()}</i></div>`; }).join('');
  const weekDays = DAYS.filter((_, k) => studied(dayOf(k))).length;
  const [next] = nextLessons(s, P.lessons);
  const xt = s.xp?.total || 0, lv = levelOf(xt);

  const cnt = t => P.lessons.filter(l => l.type === t).length;
  const SECS = [
    ['listen', '#/hub/type', 'keyboard', `${cnt('type')} bài`, 'Gõ câu', 'Gõ lại câu mẫu, sai đâu sửa đó'],
    ['vocab', '#/hub/words', 'cards', `${sm.words} từ`, 'Từ vựng', 'Học từ mới, ôn khi sắp quên'],
    ['grammar', '#/hub/grammar', 'grammar', `${cnt('grammar')} bài`, 'Ngữ pháp', 'Học từng bước, đủ mọi cấp'],
    ['read', '#/hub/read', 'translate', `${cnt('read')} bài`, 'Đọc & dịch', 'Dịch từng câu, chấm hai tầng'],
    ['dict', '#/dict', 'book', 'Tra cứu', 'Từ điển', 'Nghĩa, cách đọc và ví dụ'],
    ['video', '#/video', 'video', 'YouTube', 'Video', 'Chép chính tả, nhại giọng, quiz'],
    ['speak', '#/phon', 'volume', '44 âm', 'Phát âm', 'Khẩu hình, cặp âm dễ nhầm'],
    ['path', '#/path', 'route', `${P.path.level}`, 'Lộ trình', `${P.path.levels[0]} đến ${P.path.levels.at(-1)}, theo từng chương`],
  ];
  const d0 = new Date();

  view.innerHTML = `
    <div class="aio-hero">${mascot(64, 'data-hello')}<h1>Chào ${esc(CONFIG.learner)}, học tiếp nhé.</h1>
      <div class="row" style="gap:14px;align-items:center;flex-wrap:wrap">
        <span class="kpi" style="padding:6px 10px"><b>${d0.getDate()}</b><span>Tháng ${d0.getMonth() + 1}</span></span>
        <span class="kpi" style="padding:6px 10px"><b>${flame(st)} ${st}</b><span>Chuỗi ngày</span></span>
        <div class="week" style="flex:1;min-width:260px">${week}</div>
        <span class="meta">Tuần này <b>${weekDays}/7</b> ngày</span></div></div>

    <a class="card aio-xp" href="#/xp"><span class="aio-lv">Cấp <b>${lv.level}</b></span>
      <span class="body"><b><span data-count="${xt}">${xt}</span> XP</b> <span class="muted small">· hôm nay +${xpToday(s)} · tháng này ${xpMonth(s)}</span>
        <div class="bar"><i style="width:${(xt - lv.from) / (lv.to - lv.from) * 100}%"></i></div>
        <span class="muted small">Còn ${lv.left} XP lên cấp ${lv.level + 1}</span></span></a>

    <div class="row" style="align-items:baseline;gap:12px"><h2 style="margin-bottom:4px">Hôm nay học gì?</h2><span class="muted small">Mỗi ngày một chút, đều đặn là được.</span></div>
    <div class="aio-secs">${SECS.map(([k, href, ic, n, t, d]) => `<a class="aio-sec" data-skill="${k}" href="${href}"><small>${esc(n)}</small><b>${t}</b><span>${d}</span><i class="art">${icon(ic, 74)}</i></a>`).join('')}</div>

    <div class="aio-home">
    <div class="card">
      <div class="plan-head"><div><h2 style="margin:0">Kế hoạch hôm nay.</h2></div>
        <span class="donering">${ring(plan.length ? doneN / plan.length : 0, { size: 58, stroke: 6, label: `${doneN}/${plan.length}` })}</span></div>
      ${plan.map(x => `<a class="card task ${x.done ? 'done' : ''} ${x.next ? 'attn' : ''}" data-skill="${x.skill}" href="${x.href}">
        <span class="chip">${x.done ? '✓' : icon(x.skill === 'vocab' ? 'cards' : x.skill === 'speak' ? 'mic' : x.skill === 'grammar' ? 'grammar' : x.skill === 'read' ? 'translate' : 'keyboard', 20)}</span>
        <span class="body"><span class="muted small">${x.k}</span><h3>${x.title}</h3><div class="meta">${x.meta}</div></span>
        ${x.next ? '<span class="badge warn">Tiếp theo</span>' : `<span class="muted small">🕒 ~${x.mins} phút</span>`}</a>`).join('')}
      <div class="bar" title="Phút học hôm nay"><i style="width:${Math.min(100, mins / DAILY_MINUTES * 100)}%"></i></div>
      <p class="muted small" style="margin:0">Hôm nay ${mins}/${DAILY_MINUTES} phút</p>
    </div>

    <a class="card" href="#/path" data-skill="path" style="display:block">
      <div class="row" style="justify-content:space-between"><h2 style="margin:0">Lộ trình.</h2><span class="muted small">Mở →</span></div>
      <div class="row" style="align-items:flex-end;gap:10px"><b class="aio-big"><span data-count="${sm.pct}">${sm.pct}</span>%</b><span class="meta">chặng đường hoàn thành ${esc(P.path.level)}</span></div>
      <div class="bar"><i style="width:${sm.pct}%"></i></div>
      <div class="kpis" style="margin:0"><div class="kpi"><b><span data-count="${sm.done}">${sm.done}</span>/${sm.total}</b><span>Bài đã học</span></div><div class="kpi"><b>${learnedCount(s.srs)}</b><span>Từ đã thuộc</span></div></div>
      ${P.path.chapters.map((c, ci) => { const d = c.lessons.filter(l => s.path?.[l.id]?.done).length; return `<div class="aio-chrow ${next && next.chapter.id === c.id ? 'on' : ''}"><span class="muted small">Chương ${ci + 1}</span><b>${esc(c.title)}</b><span class="muted small">${d}/${c.lessons.length}</span></div>`; }).join('')}
    </a>
    </div>`;
}
