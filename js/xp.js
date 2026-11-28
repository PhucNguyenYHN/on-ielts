// XP và cấp (hồ sơ CONFIG.aio). Lưu trong state.xp = { total, months: { 'YYYY-MM': n }, days: { 'YYYY-MM-DD': n } }.
// Mỗi việc cộng một khoản cố định, bảng RULES hiện cho người học xem để biết XP từ đâu ra.
import { today } from './util.js';

export const RULES = [
  ['Gõ câu: đúng ngay lần đầu', 2], ['Gõ câu: sửa rồi mới đúng', 1], ['Xong một bài gõ câu', 10],
  ['Nạp sâu: học xong một từ', 3], ['Flashcard: ghi một thẻ vào lịch ôn', 1],
  ['Ngữ pháp: câu bài tập đúng', 1], ['Ngữ pháp: lên một bậc thành thạo', 20],
  ['Dịch: câu đúng', 3], ['Dịch: câu gần đúng', 1],
  ['Video: chép hoặc nói đúng một câu', 1], ['Video: nộp quiz', 5],
];

// Cấp k bắt đầu từ 25·k·(k−1) XP: cấp 2 ở 50, cấp 3 ở 150, cấp 4 ở 300…
export const levelStart = k => 25 * k * (k - 1);
export function levelOf(total) {
  let k = 1;
  while (total >= levelStart(k + 1)) k++;
  return { level: k, from: levelStart(k), to: levelStart(k + 1), left: levelStart(k + 1) - total };
}

export function addXP(store, n) {
  if (!n) return;
  const d = today(), m = d.slice(0, 7);
  store.update(s => {
    const x = (s.xp ||= { total: 0, months: {}, days: {} });
    x.total += n;
    x.months[m] = (x.months[m] || 0) + n;
    x.days[d] = (x.days[d] || 0) + n;
    // chỉ giữ 60 ngày gần nhất cho gọn
    const keys = Object.keys(x.days).sort();
    if (keys.length > 60) keys.slice(0, keys.length - 60).forEach(k => delete x.days[k]);
  });
  toast(`+${n} XP`);
}

export const xpMonth = s => s.xp?.months?.[today().slice(0, 7)] || 0;
export const xpToday = s => s.xp?.days?.[today()] || 0;

let tT = 0;
function toast(text) {
  let el = document.querySelector('.xp-toast');
  if (!el) { el = document.createElement('div'); el.className = 'xp-toast'; document.body.appendChild(el); }
  el.textContent = text;
  el.classList.add('on');
  clearTimeout(tT);
  tT = setTimeout(() => el.classList.remove('on'), 1200);
}
