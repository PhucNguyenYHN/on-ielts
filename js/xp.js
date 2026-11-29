// XP và cấp (hồ sơ CONFIG.aio). Lưu trong state.xp = { total, months: { 'YYYY-MM': n }, days: { 'YYYY-MM-DD': n } }.
// Mỗi việc cộng một khoản cố định, bảng RULES hiện cho người học xem để biết XP từ đâu ra.
import { today } from './util.js';
import { mascot, mood } from './motion.js';
import { confetti } from './fx.js';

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
  const before = levelOf(store.get().xp?.total || 0).level;
  store.update(s => {
    const x = (s.xp ||= { total: 0, months: {}, days: {} });
    x.total += n;
    x.months[m] = (x.months[m] || 0) + n;
    x.days[d] = (x.days[d] || 0) + n;
    // chỉ giữ 60 ngày gần nhất cho gọn
    const keys = Object.keys(x.days).sort();
    if (keys.length > 60) keys.slice(0, keys.length - 60).forEach(k => delete x.days[k]);
  });
  if (!isAio()) { toast(`+${n} XP`); return; }
  if (!isReduced()) flyXP(n); else toast(`+${n} XP`);
  const after = levelOf(store.get().xp.total).level;
  if (after > before) levelUp(after);
}

export const xpMonth = s => s.xp?.months?.[today().slice(0, 7)] || 0;
export const xpToday = s => s.xp?.days?.[today()] || 0;

const isAio = () => document.body.classList.contains('aio');
const isReduced = () => document.documentElement.dataset.motion === 'reduce';

// Nhãn +n XP nổi lên từ nơi vừa bấm; mỗi lần một phần tử riêng, tự xóa khi xong.
function flyXP(n) {
  const src = [...document.querySelectorAll('.ok')].pop();
  const act = document.activeElement;
  const anchor = act && act !== document.body && act.getBoundingClientRect().width ? act : src;
  const r = anchor?.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'aio-xpfly';
  el.textContent = `✦ +${n} XP`;
  el.style.left = `${r && r.width ? r.left + r.width / 2 : innerWidth / 2}px`;
  el.style.top = `${r && r.width ? Math.max(40, r.top) : innerHeight - 90}px`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1000);
}

// Lớp phủ ăn mừng lên cấp: Enter, Esc, bấm nền hoặc nút "Tiếp tục" để đóng.
function levelUp(level) {
  document.querySelector('.lvup')?.remove();
  const el = document.createElement('div');
  el.className = 'lvup';
  el.setAttribute('role', 'dialog');
  el.innerHTML = `<div class="lvup-card"><div class="lvup-rays"></div>${mascot(120, 'data-lvup')}
    <div class="lvup-title">Lên cấp ${level}!</div><button class="btn attn" type="button">Tiếp tục</button></div>`;
  const close = () => { el.remove(); document.removeEventListener('keydown', onKey, true); };
  const onKey = e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
  document.addEventListener('keydown', onKey, true);
  el.onclick = e => { if (e.target === el || e.target.closest('button')) close(); };
  document.body.appendChild(el);
  mood(el, 'mung');
  el.querySelector('button').focus();
  confetti(140);
}

let tT = 0;
function toast(text) {
  let el = document.querySelector('.xp-toast');
  if (!el) { el = document.createElement('div'); el.className = 'xp-toast'; document.body.appendChild(el); }
  el.textContent = text;
  el.classList.add('on');
  clearTimeout(tT);
  tT = setTimeout(() => el.classList.remove('on'), 1200);
}
