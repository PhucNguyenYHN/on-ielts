// Lộ trình kiểu AIO (hồ sơ có CONFIG.aio): cấp → chương → bài (gõ câu hoặc nhóm từ).
// Tiến độ lưu trong state.path: mã bài -> { done, acc (% đúng lần đầu), ts, n (số lần làm) }.
import { loadContent } from './util.js';
import * as store from './store.js';

// Phút học mỗi ngày: người học chọn trong Cài đặt (state.prefs.dailyMin), mặc định 30
export let DAILY_MINUTES = store.get().prefs?.dailyMin || 30;
export function setDailyMinutes(n) { DAILY_MINUTES = n; store.update(s => { s.prefs.dailyMin = n; }); }

// Dạng bài: tên hiển thị, màu (data-skill), đường dẫn
export const KINDS = {
  words: ['Từ vựng', 'vocab', l => `#/path/w/${l.id}`],
  type: ['Gõ câu', 'listen', l => `#/type/${l.id}`],
  grammar: ['Ngữ pháp', 'grammar', l => `#/gram/${l.id}`],
  read: ['Đọc & dịch', 'read', l => `#/trans/${l.id}`],
};
export const lessonHref = l => KINDS[l.type][2](l);

// Mỗi cấp một tệp nội dung. A2 có thêm path2.json (ngữ pháp, dịch); các cấp sau để sẵn mọi bài trong một tệp.
export const LEVEL_FILES = { A2: 'path', B1: 'path-b1', TMCT: 'path-tmct' };
export const curLevel = () => { const l = store.get().prefs?.pathLevel; return LEVEL_FILES[l] ? l : 'A2'; };
export function setLevel(l) { if (LEVEL_FILES[l]) store.update(s => { s.prefs.pathLevel = l; }); }

async function loadLevel(level) {
  if (level !== 'A2') return loadContent(LEVEL_FILES[level]);
  const [path0, extra] = await Promise.all([loadContent('path'), loadContent('path2').catch(() => ({}))]);
  // Thêm bài ngữ pháp (sau bài từ vựng) và bài đọc & dịch (cuối chương) từ path2.json
  return { ...path0, chapters: path0.chapters.map(c => {
    const x = extra[c.id] || {}, ls = [...c.lessons];
    if (x.grammar) ls.splice(1, 0, x.grammar);
    if (x.read) ls.push(x.read);
    return { ...c, lessons: ls };
  }) };
}
const flat = p => p.chapters.flatMap((c, ci) => c.lessons.map((l, li) => ({ ...l, chapter: c, ci, li, level: p.level })));

// level bỏ trống = cấp người học đang chọn. Kho từ và lessonOf dùng chung mọi cấp (thẻ ôn, link bài của cấp khác vẫn mở được).
export async function loadPath(level = curLevel()) {
  const levels = Object.keys(LEVEL_FILES);
  const [vocab, ...all] = await Promise.all([loadContent('vocab'), ...levels.map(l => loadLevel(l).catch(() => null))]);
  const byLevel = Object.fromEntries(levels.map((l, k) => [l, all[k]]).filter(([, p]) => p));
  const path = byLevel[level] || byLevel.A2;
  // Kho từ chung: từ của lộ trình bổ sung phiên âm, nghĩa, ví dụ cho từ trùng trong vocab.json
  const byW = Object.fromEntries(vocab.map(v => [v.w, v]));
  for (const p of Object.values(byLevel)) for (const [w, v] of Object.entries(p.words || {})) byW[w] = { ...(byW[w] || {}), ...v, t: byW[w]?.t || 'Lộ trình' };
  // Từ người học tự lưu từ Từ điển
  for (const [w, v] of Object.entries(store.get().mywords || {})) byW[w] ||= v;
  const lessons = flat(path);
  const every = Object.values(byLevel).flatMap(flat);
  return { path, lessons, byW, levels: Object.keys(byLevel), lessonOf: id => lessons.find(l => l.id === id) || every.find(l => l.id === id) };
}

// Phút ước tính cho một bài
export const lessonMins = l => l.type === 'words' ? Math.max(5, Math.round(l.words.length * 1.4))
  : l.type === 'grammar' ? 12 : l.type === 'read' ? Math.max(5, l.items.length * 2) : Math.max(5, Math.round(l.items.length * 0.6));

export const isDone = (s, l) => !!s.path?.[l.id]?.done;

// Bài kế tiếp: bài đầu tiên chưa xong theo thứ tự lộ trình
export const nextLessons = (s, lessons, n = 1) => lessons.filter(l => !isDone(s, l)).slice(0, n);

export function summary(s, P) {
  const total = P.lessons.length, done = P.lessons.filter(l => isDone(s, l)).length;
  const words = [...new Set(P.lessons.flatMap(l => l.type === 'words' ? l.words : []))];
  const known = words.filter(w => s.srs[w]).length;
  const leftMins = P.lessons.filter(l => !isDone(s, l)).reduce((a, l) => a + lessonMins(l), 0);
  // Ước số tuần còn lại: mỗi ngày học DAILY_MINUTES, khoảng một nửa thời gian dành cho bài mới (nửa còn lại ôn)
  const weeks = Math.max(1, Math.ceil(leftMins / (DAILY_MINUTES * 0.5) / 7));
  return { total, done, pct: total ? Math.round(done / total * 100) : 0, words: words.length, known, leftMins, weeks };
}

export function saveLesson(store, id, acc) {
  store.update(s => {
    s.path ||= {};
    const p = s.path[id] || { n: 0 };
    s.path[id] = { done: true, acc: Math.max(acc, p.acc || 0), ts: Date.now(), n: (p.n || 0) + 1 };
  });
}
