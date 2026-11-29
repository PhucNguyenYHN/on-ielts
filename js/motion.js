// Chuyển động cho hồ sơ aio: hiệu ứng vào trang, đếm số, và linh vật Tim.
// Phần kiểu dáng nằm ở motion.css. Chỉ gọi khi CONFIG.aio.
import * as store from './store.js';

const FLOAT_SCREENS = new Set(['type', 'gram', 'deep', 'flash', 'trans', 'lvtest', 'phon']);
const STAGGER_MAX = 8;
const OK_SEL = '.aio-opts button.ok, .aio-slot.ok, .aio-mask.ok, .good-t';
const BAD_SEL = '.aio-opts button.bad, .aio-slot.bad, .aio-mask.bad, .bad-t';

let watcher = null, floatEl = null;

// ---------- Bật / tắt ----------
export const motionPref = () => store.get().prefs?.motion === 'reduce' ? 'reduce' : 'full';
const reduced = () => document.documentElement.dataset.motion === 'reduce';

export function applyMotion() {
  const off = motionPref() === 'reduce'; // không theo cài đặt hệ điều hành: nhiều máy Windows tắt hiệu ứng sẵn
  document.documentElement.dataset.motion = off ? 'reduce' : 'full';
}

export function setMotion(v) {
  store.update(s => { s.prefs.motion = v; });
  applyMotion();
}

// ---------- Linh vật Tim ----------
export function mascot(size = 64, attrs = '') {
  return `<svg ${attrs} class="tim tim-idle" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">
    <g class="rig">
      <g stroke="#c9453e" stroke-width="3" fill="#f0625a"><rect x="31" y="84" width="14" height="12" rx="6"/><rect x="55" y="84" width="14" height="12" rx="6"/></g>
      <g class="body">
        <path d="M50 88C20 66 8 48 8 32 8 18 19 9 31 9c9 0 16 5 19 12 3-7 10-12 19-12 12 0 23 9 23 23 0 16-12 34-42 56z" fill="#f0625a" stroke="#c9453e" stroke-width="3" stroke-linejoin="round"/>
        <ellipse cx="29" cy="24" rx="7" ry="4" fill="#fff" opacity=".35" transform="rotate(-30 29 24)"/>
        <circle cx="24" cy="52" r="6" fill="#ff9aa2" opacity=".75"/><circle cx="76" cy="52" r="6" fill="#ff9aa2" opacity=".75"/>
        <g class="eyes" fill="#1f1d1a"><ellipse cx="36" cy="38" rx="5" ry="7"/><ellipse cx="64" cy="38" rx="5" ry="7"/></g>
        <path class="smile" d="M42 53q8 9 16 0" fill="none" stroke="#1f1d1a" stroke-width="3" stroke-linecap="round"/>
        <ellipse class="o-mouth" cx="50" cy="57" rx="5" ry="6" fill="#7a1f1a"/>
        <path class="sad-mouth" d="M43 60q7-7 14 0" fill="none" stroke="#1f1d1a" stroke-width="3" stroke-linecap="round"/>
      </g>
      <g fill="none" stroke="#c9453e" stroke-width="5" stroke-linecap="round">
        <path d="M11 50Q1 56 4 65"/><path class="arm-r" d="M89 50Q99 56 96 65"/></g>
    </g></svg>`;
}

const MOODS = { vui: 1600, mung: 2400, ngac: 1600, buon: 1600, chao: 1600 };

// m: idle | vui | mung | ngac | buon | chao. Tâm trạng tạm thời tự về idle.
export function mood(el, m) {
  const svg = el?.classList.contains('tim') ? el : el?.querySelector('.tim');
  if (!svg) return;
  clearTimeout(svg._t);
  svg.setAttribute('class', 'tim'); // bỏ lớp cũ rồi đọc lại bố cục để animation chạy lại từ đầu
  void svg.getBoundingClientRect();
  svg.classList.add(`tim-${m}`);
  if (MOODS[m]) svg._t = setTimeout(() => mood(svg, 'idle'), MOODS[m]);
}

function floatMascot(view, name) {
  if (!FLOAT_SCREENS.has(name)) return;
  floatEl = document.createElement('div');
  floatEl.className = 'tim-float';
  floatEl.innerHTML = mascot(56);
  document.body.appendChild(floatEl);
  const react = n => {
    if (n.nodeType !== 1) return;
    if (n.matches(BAD_SEL) || n.querySelector(BAD_SEL)) mood(floatEl, 'ngac');
    else if (n.matches(OK_SEL) || n.querySelector(OK_SEL)) mood(floatEl, 'vui');
    if (n.matches('.result-big') || n.querySelector('.result-big')) mood(floatEl, (n.matches('.pass') || n.querySelector('.result-big.pass')) ? 'mung' : 'buon');
  };
  watcher = new MutationObserver(ms => ms.forEach(m => {
    if (m.type === 'attributes') react(m.target); else m.addedNodes.forEach(react);
  }));
  watcher.observe(view, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
}

// ---------- Vào trang ----------
function stagger(list) {
  [...list].forEach((el, i) => { el.style.setProperty('--k', Math.min(i, STAGGER_MAX)); el.classList.add('m-in'); });
}

function countUp(el) {
  const to = +el.dataset.count;
  if (reduced() || !Number.isFinite(to) || to <= 0) { el.textContent = Number.isFinite(to) ? to : el.textContent; return; }
  const t0 = performance.now(), DUR = 700;
  const step = t => {
    const p = Math.min(1, (t - t0) / DUR);
    el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
    if (p < 1 && el.isConnected) requestAnimationFrame(step);
  };
  el.textContent = 0;
  requestAnimationFrame(step);
}

// Gọi sau khi màn đã gắn vào trang. name là tên route.
export function enter(view, name) {
  leave();
  applyMotion();
  const grids = '.aio-secs, .aio-vids, .aio-grid';
  const direct = [...view.children].filter(el => !el.matches(grids));
  stagger(direct);
  view.querySelectorAll(grids).forEach(g => stagger(g.children));
  view.querySelectorAll('[data-count]').forEach(countUp);
  const hello = view.querySelector('.tim[data-hello]');
  if (hello) mood(hello, 'chao');
  floatMascot(view, name);
}

// Rời màn: bỏ linh vật nổi và bộ theo dõi
export function leave() {
  watcher?.disconnect(); watcher = null;
  floatEl?.remove(); floatEl = null;
}
