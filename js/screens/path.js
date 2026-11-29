// Màn Lộ trình (hồ sơ CONFIG.aio): cấp → chương → bài, có "Tiếp theo", % chặng và dự báo số tuần.
import * as store from '../store.js';
import { esc } from '../util.js';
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
          <span class="row" style="justify-content:space-between"><b>${esc(c.title)}</b><span class="badge ${d === ls.length ? 'done' : ''}">${d}/${ls.length}</span></span></summary>
        <div class="aio-grid">${ls.map(l => {
          const done = isDone(s, l), isNext = next && l.id === next.id;
          return `<a class="aio-lesson ${done ? 'done' : ''} ${isNext ? 'next' : ''}" data-skill="${KIND[l.type][1]}" href="${lessonHref(l)}">
            <span class="muted small">${KIND[l.type][0]}${done && s.path[l.id].acc != null ? ` · ${s.path[l.id].acc}%` : ''}</span>
            <b>${esc(l.title)}</b>
            <span class="aio-tag">${done ? '✓ Đã học' : isNext ? 'Tiếp theo' : `${lessonMins(l)} phút`}</span></a>`;
        }).join('')}</div></details>`;
    }).join('')}`;
  view.querySelectorAll('[data-lvl]').forEach(b => { b.onclick = () => { setLevel(b.dataset.lvl); pathScreen(view, []); }; });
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
