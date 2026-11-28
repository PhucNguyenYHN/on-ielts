// Trang của một mảng (hồ sơ CONFIG.aio): #/hub/type|words|grammar|read — các bài cùng dạng trong lộ trình, theo chương.
import * as store from '../store.js';
import { esc } from '../util.js';
import { loadPath, lessonMins, isDone, KINDS, lessonHref } from '../path.js';
import { LEVELS } from './gram.js';

const HEAD = {
  type: ['Gõ câu', 'Gõ lại câu mẫu, sai đâu sửa đó. Từ → cụm → câu.'],
  words: ['Từ vựng', 'Học từ mới theo chương: nạp sâu 5 bước hoặc flashcard 4 mức, ôn đúng lúc sắp quên.'],
  grammar: ['Ngữ pháp', 'Học từng bước: giải thích, làm mẫu, luyện tập có gợi ý, lỗi hay gặp, kiểm tra cuối.'],
  read: ['Đọc & dịch', 'Dịch từng câu sang tiếng Anh, so với nhiều bản dịch mẫu; câu khác mẫu thì nhờ AI chấm.'],
};

export default async function hub(view, [kind = 'type']) {
  const P = await loadPath();
  const s = store.get();
  const all = P.lessons.filter(l => l.type === kind);
  const nx = all.find(l => !isDone(s, l));
  const done = all.filter(l => isDone(s, l)).length;
  const extra = kind === 'read' ? `<a class="btn" href="#/trans/random">Dịch ngẫu nhiên 10 câu</a><a class="btn ghost" href="#/reader">Đọc báo song ngữ</a>` : kind === 'words' ? `<a class="btn" href="#/flash">Ôn thẻ đến hạn</a><a class="btn ghost" href="#/vocab">Kho từ</a>` : '';
  view.innerHTML = `<div class="aio-hub-head"><p class="eyebrow">${done}/${all.length} bài · Lộ trình ${esc(P.path.level)}</p><h1>${HEAD[kind][0]}.</h1><p>${HEAD[kind][1]}</p>
      <div class="row" style="margin-top:12px">${nx ? `<a class="btn" href="${lessonHref(nx)}">Học tiếp: ${esc(nx.title)} →</a>` : ''}${extra}</div></div>
    ${P.path.chapters.map((c, ci) => {
      const ls = all.filter(l => l.chapter.id === c.id);
      if (!ls.length) return '';
      return `<h2>Chương ${ci + 1}. ${esc(c.title)}</h2><div class="aio-grid">${ls.map(l => {
        const d = isDone(s, l), g = s.gram2?.[l.id];
        const tag = kind === 'grammar' && g?.lv ? LEVELS[g.lv] : d ? `✓ ${s.path[l.id].acc ?? ''}${s.path[l.id].acc != null ? '%' : ''}` : `${lessonMins(l)} phút`;
        return `<a class="aio-lesson ${d ? 'done' : ''} ${nx && nx.id === l.id ? 'next' : ''}" data-skill="${KINDS[l.type][1]}" href="${lessonHref(l)}">
          <span class="muted small">${KINDS[l.type][0]}</span><b>${esc(l.title)}</b><span class="aio-tag">${tag}</span></a>`;
      }).join('')}</div>`;
    }).join('')}`;
}
