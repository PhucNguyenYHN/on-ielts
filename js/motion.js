// Chuyển động cho hồ sơ aio: hiệu ứng vào trang, đếm số, và linh vật Gà Bông.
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

// ---------- Linh vật Gà Bông ----------
// Hệ tọa độ viewBox 100x100; CSS (motion.css) đặt transform-origin theo các tọa độ này.
export function mascot(size = 64, attrs = '') {
  return `<svg ${attrs} class="ga ga-idle" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">
    <g class="rig">
      <g fill="#fff3dc" stroke="#e8c99a" stroke-width="2.5" stroke-linejoin="round"><path d="M74 46Q94 34 92 22Q82 28 72 36z"/><path d="M76 54Q98 48 97 38Q86 40 75 46z"/></g>
      <g fill="none" stroke="#f59e0b" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
        <path d="M40 87V94M40 94L33 97M40 94V98M40 94L47 97"/><path d="M60 87V94M60 94L53 97M60 94V98M60 94L67 97"/></g>
      <g class="m-comb" fill="#e5484d" stroke="#b8343a" stroke-width="2"><circle cx="41" cy="21" r="6.5"/><circle cx="50" cy="16" r="7"/><circle cx="59" cy="21" r="6.5"/></g>
      <g class="body">
        <path d="M50 22C73 22 83 42 83 61 83 80 69 90 50 90 31 90 17 80 17 61 17 42 27 22 50 22z" fill="#fff8ec" stroke="#e8c99a" stroke-width="3"/>
        <ellipse cx="50" cy="71" rx="18" ry="15" fill="#fffdf7"/>
        <circle cx="31" cy="52" r="5.5" fill="#ffb4b0" opacity=".8"/><circle cx="69" cy="52" r="5.5" fill="#ffb4b0" opacity=".8"/>
        <g class="eyes" fill="#1f1d1a"><circle cx="39" cy="41" r="5"/><circle cx="61" cy="41" r="5"/>
          <circle cx="40.8" cy="39.2" r="1.7" fill="#fff"/><circle cx="62.8" cy="39.2" r="1.7" fill="#fff"/></g>
        <path class="wattle" d="M47 58Q50 67 53 58z" fill="#e5484d"/>
        <path class="o-mouth" d="M44 53Q50 66 56 53z" fill="#7a1f1a"/>
        <path class="beak" d="M43 48Q50 46 57 48L50 57z" fill="#f59e0b" stroke="#d97706" stroke-width="1.5" stroke-linejoin="round"/>
        <g class="sad-mouth" fill="none" stroke="#1f1d1a" stroke-width="2.5" stroke-linecap="round"><path d="M32 33L45 37M68 33L55 37"/></g>
        <path class="sad-mouth" d="M33 46Q31 52 33 54Q36 52 33 46z" fill="#7dd3fc"/>
      </g>
      <g fill="#fff3dc" stroke="#e8c99a" stroke-width="2.5" stroke-linejoin="round">
        <path class="wing-l" d="M19 56C7 58 5 71 13 77 21 75 24 64 19 56z"/><path class="wing-r" d="M81 56C93 58 95 71 87 77 79 75 76 64 81 56z"/></g>
    </g></svg>`;
}

const MOODS = { vui: 1600, mung: 2400, ngac: 1600, buon: 1600, chao: 1600 };

// m: idle | vui | mung | ngac | buon | chao. Tâm trạng tạm thời tự về idle.
export function mood(el, m) {
  const svg = el?.classList.contains('ga') ? el : el?.querySelector('.ga');
  if (!svg) return;
  clearTimeout(svg._t);
  svg.setAttribute('class', 'ga'); // bỏ lớp cũ rồi đọc lại bố cục để animation chạy lại từ đầu
  void svg.getBoundingClientRect();
  svg.classList.add(`ga-${m}`);
  if (MOODS[m]) svg._t = setTimeout(() => mood(svg, 'idle'), MOODS[m]);
}

function floatMascot(view, name) {
  if (!FLOAT_SCREENS.has(name)) return;
  floatEl = document.createElement('div');
  floatEl.className = 'ga-float';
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
  const hello = view.querySelector('.ga[data-hello]');
  if (hello) mood(hello, 'chao');
  floatMascot(view, name);
}

// Rời màn: bỏ linh vật nổi và bộ theo dõi
export function leave() {
  watcher?.disconnect(); watcher = null;
  floatEl?.remove(); floatEl = null;
}
