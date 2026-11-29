// Màn Lộ trình (hồ sơ CONFIG.aio): cấp → chương → bài, có "Tiếp theo", % chặng và dự báo số tuần.
import * as store from '../store.js';
import { esc } from '../util.js';
import { mascot } from '../motion.js';
import { loadPath, lessonMins, isDone, nextLessons, summary, DAILY_MINUTES, KINDS as KIND, lessonHref, setLevel } from '../path.js';

export { lessonHref };

export default async function pathScreen(view, [sub, id]) {
  const P = await loadPath();
  if (sub === 'w') return wordsChoice(view, P, P.lessonOf(id));
  const s = store.get();
  const sm = summary(s, P);
  const [next] = nextLessons(s, P.lessons);
  const curCh = next ? next.chapter.id : null;

  view.innerHTML = `
    <div class="card aio-head" data-skill="test">
      <div class="row" style="justify-content:space-between;align-items:flex-start">
        <h1 style="margin:0">Lộ trình học tập.</h1>
        ${next ? `<a class="btn attn" href="${lessonHref(next)}">Học tiếp →</a>` : ''}
      </div>
      ${next ? `<p class="meta" style="margin:6px 0 0">Tiếp theo: <b>${esc(next.title)}</b> · ${lessonMins(next)} phút</p>` : '<p class="meta">Đã xong cả chặng A2 🎉</p>'}
    </div>

    <div class="card">
      <div class="aio-levels">${P.path.levels.map(lv => P.levels.includes(lv) ? `<button class="${lv === P.path.level ? 'on' : ''}" data-lvl="${lv}">${lv}${s.lvtest?.[lv]?.pass ? ' ✓' : ''}</button>` : `<span class="off">${lv} <small>sắp có</small></span>`).join('')}${P.levels.includes('TMCT') ? `<button class="${P.path.level === 'TMCT' ? 'on' : ''}" data-lvl="TMCT">🫀 Chuyên ngành tim mạch can thiệp</button>` : ''}</div>
      <div class="row" style="align-items:flex-end;gap:10px;margin-top:10px"><b class="aio-big"><span data-count="${sm.pct}">${sm.pct}</span>%</b><span class="meta">chặng đường hoàn thành ${esc(P.path.level)}</span></div>
      <div class="bar"><i style="width:${sm.pct}%"></i></div>
      <div class="kpis" style="margin:4px 0 0">
        <div class="kpi"><b><span data-count="${sm.done}">${sm.done}</span>/${sm.total}</b><span>Bài đã học</span></div>
        <div class="kpi"><b>${sm.known}/${sm.words}</b><span>Từ đã học, đã biết</span></div>
      </div>
      <p class="meta" style="margin:10px 0 0">⏱ ${DAILY_MINUTES} phút mỗi ngày: còn khoảng <b>${sm.weeks} tuần</b> để xong ${esc(P.path.level)}. Mục tiêu: ${esc(P.path.goal)}.</p>
      <div class="row" style="margin-top:10px;justify-content:space-between;align-items:center"><span>📝 <b>Bài kiểm tra lên cấp</b> ${s.lvtest?.[P.path.level]?.pass ? '<span class="badge done">Đã đạt</span>' : s.lvtest?.[P.path.level] ? `<span class="badge">${s.lvtest[P.path.level].pct}%</span>` : ''}</span><a class="btn ghost" href="#/lvtest">Làm bài →</a></div>
    </div>

    ${P.path.chapters.map((c, ci) => {
      const ls = c.lessons, d = ls.filter(l => isDone(s, l)).length;
      return `<details class="card aio-ch" ${c.id === curCh || (!curCh && ci === 0) ? 'open' : ''}>
        <summary><span class="muted small">Chương ${ci + 1}/${P.path.chapters.length} · ${esc(c.note)}</span>
          <span class="row" style="justify-content:space-between"><b>${esc(c.title)}</b><span class="badge ${d === ls.length ? 'done' : ''}">${d}/${ls.length}</span></span>
          <span class="aio-dots">${ls.map(l => `<i class="${isDone(s, l) ? 'on' : ''}" data-skill="${KIND[l.type][1]}"></i>`).join('')}</span></summary>
        ${mapHtml(s, ls, next)}</details>`;
    }).join('')}`;
  view.querySelectorAll('[data-lvl]').forEach(b => { b.onclick = () => { setLevel(b.dataset.lvl); pathScreen(view, []); }; });
}

// Con đường uốn lượn của một chương: nút tròn so le theo sóng sin, nối bằng đường cong nét đứt.
// Tọa độ SVG là hệ viền ảo rộng 180 (biên độ 90); CSS co theo bề ngang (--amp, --mw) trên điện thoại.
const ROW = 96, AMP = 90;
function mapHtml(s, ls, next) {
  const xs = ls.map((_, i) => Math.round(Math.sin(i * Math.PI / 2)));
  const pt = i => [xs[i] * AMP, i * ROW + ROW / 2];
  let d = '';
  ls.forEach((_, i) => {
    const [x, y] = pt(i);
    if (!i) { d = `M${x} ${y}`; return; }
    const [px, py] = pt(i - 1), my = (py + y) / 2;
    d += `C${px} ${my} ${x} ${my} ${x} ${y}`;
  });
  const stops = ls.map((l, i) => {
    const done = isDone(s, l), isNext = next && l.id === next.id, f = xs[i];
    const side = f > 0 ? 'to-l' : 'to-r';
    const sub = done ? `✓ Đã học${s.path[l.id].acc != null ? ` · ${s.path[l.id].acc}%` : ''}` : `${lessonMins(l)} phút`;
    return `<a class="aio-stop ${done ? 'done' : ''} ${isNext ? 'next' : ''}" style="--f:${f};--k:${Math.min(i, 10)}" data-skill="${KIND[l.type][1]}" href="${lessonHref(l)}">
      <span class="aio-pin ${side}">
        ${isNext ? '<span class="aio-start">Bắt đầu</span><span class="aio-ping"></span>' : ''}
        <span class="aio-node">${done ? '✓' : i + 1}</span>
        ${isNext ? `<span class="aio-chick">${mascot(40)}</span>` : ''}
        <span class="aio-lab"><b>${esc(l.title)}</b><small>${KIND[l.type][0]} · ${sub}</small></span>
      </span></a>`;
  }).join('');
  const h = ls.length * ROW;
  return `<div class="aio-map" style="height:${h}px">
    <svg class="aio-road" viewBox="${-AMP} 0 ${AMP * 2} ${h}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}" fill="none"/></svg>${stops}</div>`;
}

// Bài nhóm từ: chọn Nạp sâu ghi nhớ hoặc Nạp nhanh với Flashcard
function wordsChoice(view, P, l) {
  if (!l) { view.innerHTML = '<div class="card"><h3>Không tìm thấy bài</h3><a class="btn" href="#/path">Về Lộ trình</a></div>'; return; }
  view.innerHTML = `<a class="btn ghost" href="#/path">← Lộ trình</a>
    <div class="card"><p class="eyebrow">${esc(l.chapter.title)}</p><h2 style="margin:4px 0">${esc(l.title)}</h2>
      <p class="meta">${l.words.map(w => esc(w)).join(' · ')}</p></div>
    <h3>Chọn cách học</h3>
    <a class="card task" data-skill="vocab" href="#/deep/${l.id}"><span class="chip">🎓</span><span class="body"><h3>Nạp sâu ghi nhớ</h3>
      <div class="meta">Phân loại từ, rồi học kỹ từng từ qua 5 dạng bài: chép, chọn nghĩa, nghe gõ, điền câu, nói.</div></span></a>
    <a class="card task" data-skill="listen" href="#/flash/${l.id}"><span class="chip">🃏</span><span class="body"><h3>Nạp nhanh với Flashcard</h3>
      <div class="meta">Lật thẻ, tự chấm 4 mức. Từ quên sẽ quay lại sau 1, 5 hoặc 10 phút trong phiên.</div></span></a>`;
}
