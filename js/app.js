import * as store from './store.js';
import { stop as stopTTS } from './tts.js';
import home from './screens/home.js';
import vocab from './screens/vocab.js';
import grammar from './screens/grammar.js';
import placement from './screens/placement.js';
import mic from './screens/mic.js';
import settings from './screens/settings.js';
import speak from './screens/speak.js';
import writing from './screens/writing.js';
import listen from './screens/listen.js';
import exam from './screens/exam.js';
import book from './screens/book.js';
import home2 from './screens/home2.js';
import path from './screens/path.js';
import type from './screens/type.js';
import deep from './screens/deep.js';
import flash from './screens/flash.js';
import gram from './screens/gram.js';
import xp from './screens/xp.js';
import hub from './screens/hub.js';
import trans from './screens/trans.js';
import video from './screens/video.js';
import dict from './screens/dict.js';
import reader from './screens/reader.js';
import lvtest from './screens/lvtest.js';
import phon from './screens/phon.js';

import { icon } from './icons.js';
import { CONFIG } from './config.js';
import { xung } from './util.js';
import { unlock } from './lock.js';
import { enter as motionEnter, applyMotion } from './motion.js';

// Tên hồ sơ trên thanh đầu, để biết đang học bằng tài khoản nào
import('./audio.js').then(m => m.mountAudio(document.querySelector('header.top')));
document.querySelector('.brand').insertAdjacentHTML('beforeend', ` <span class="badge">${CONFIG.learner}</span>`);

// Hồ sơ học theo lộ trình kiểu AIO (Phúc 2) có màn Hôm nay riêng
const routes = { home: CONFIG.aio ? home2 : home, path, type, deep, flash, gram, xp, hub, trans, video, dict, reader, lvtest, phon, vocab, grammar, placement, mic, settings, speak, writing, listen, exam, book };

// Thanh tab dưới: biểu tượng + nhãn
const TAB = { home: ['#/', 'home', 'Hôm nay'], vocab: ['#/vocab', 'cards', 'Từ vựng'], grammar: ['#/grammar', 'grammar', 'Ngữ pháp'], listen: ['#/listen', 'headphones', 'Nghe'], speak: ['#/speak', 'mic', 'Luyện nói'], path: ['#/path', 'target', 'Lộ trình'], video: ['#/video', 'video', 'Video'], settings: ['#/settings', 'gear', 'Cài đặt'] };
// Hồ sơ AIO trên điện thoại: thanh dưới khớp menu máy tính (Trang chủ, Lộ trình, Từ vựng mới, Video) + nút Menu mở đủ danh sách
const TABS = CONFIG.aio ? [['home', '#/', 'home', 'Trang chủ'], ['path', '#/path', 'target', 'Lộ trình'], ['vocab', '#/hub/words', 'cards', 'Từ vựng'], ['video', '#/video', 'video', 'Video'], ['menu', '#menu', 'menu', 'Menu']]
  : CONFIG.tabs.map(r => [r, ...TAB[r]]);
document.getElementById('tabs').innerHTML = TABS.map(([r, href, ic, label]) => `<a href="${href}" data-r="${r}">${icon(ic)}<span>${label}</span></a>`).join('');
// Hồ sơ kiểu AIO: nạp giao diện riêng và menu trái (máy tính)
const SEC_OF = { type: 'type', deep: 'vocab', flash: 'vocab', vocab: 'vocab', gram: 'grammar', trans: 'read', reader: 'read', video: 'video', speak: 'speak', xp: 'test', dict: 'dict', phon: 'speak', lvtest: 'test' };
const NAV = [['home', '#/', 'home', 'Trang chủ', 'path'], ['type', '#/hub/type', 'keyboard', 'Học qua gõ câu', 'listen'], ['vocab', '#/hub/words', 'cards', 'Từ vựng', 'vocab'],
  ['grammar', '#/hub/grammar', 'grammar', 'Ngữ pháp', 'grammar'], ['read', '#/hub/read', 'translate', 'Đọc & dịch', 'read'], ['dict', '#/dict', 'book', 'Từ điển', 'dict'], ['phon', '#/phon', 'volume', 'Phát âm', 'speak'], ['video', '#/video', 'video', 'Video luyện tập', 'video'],
  ['speak', '#/speak', 'mic', 'Luyện nói', 'speak'], null, ['xp', '#/xp', 'trophy', 'Tiến độ & XP', 'test'], ['path', '#/path', 'route', 'Lộ trình học tập', 'path'], ['settings', '#/settings', 'gear', 'Cài đặt', 'path']];
if (CONFIG.aio) {
  document.body.classList.add('aio');
  document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="aio.css?v=20261129c"><link rel="stylesheet" href="motion.css?v=20261129c"><link rel="stylesheet" href="css/dict.css?v=1"><link rel="stylesheet" href="css/reader.css?v=1"><link rel="stylesheet" href="css/phon.css?v=1">');
  document.body.insertAdjacentHTML('afterbegin', `<aside class="aio-nav"><a class="brand2" href="#/"><img src="icons/icon-180.png?v=1" alt="">Hi-English</a>
    ${NAV.map(n => n ? `<a class="it" data-n="${n[0]}" data-skill="${n[4]}" href="${n[1]}"><span class="ico">${icon(n[2], 16)}</span>${n[3]}</a>` : '<hr>').join('')}
    <div class="me" data-me></div></aside><div class="aio-scrim" data-scrim></div>`);
  document.querySelector('.brand').firstChild.nextSibling.textContent = 'Hi-English';
  const navToggle = on => document.body.classList.toggle('nav-open', on);
  document.querySelector('.tabs a[data-r="menu"]').addEventListener('click', e => { e.preventDefault(); navToggle(!document.body.classList.contains('nav-open')); });
  document.querySelector('[data-scrim]').addEventListener('click', () => navToggle(false));
  document.querySelector('.aio-nav').addEventListener('click', e => { if (e.target.closest('a')) navToggle(false); });
}
const navOf = (name, args) => name === 'hub' ? ({ type: 'type', words: 'vocab', grammar: 'grammar', read: 'read' })[args[0]]
  : ({ type: 'type', deep: 'vocab', flash: 'vocab', vocab: 'vocab', gram: 'grammar', trans: 'read', reader: 'read', video: 'video', speak: 'speak', book: 'speak', xp: 'xp', dict: 'dict', phon: 'phon', lvtest: 'path', path: 'path', settings: 'settings', mic: 'settings' })[name] || 'home';
function aioChrome(name, args) {
  const n = navOf(name, args);
  document.body.dataset.sec = name === 'hub' ? SEC_OF[{ words: 'vocab', read: 'trans', grammar: 'gram' }[args[0]] || args[0]] || 'path' : SEC_OF[name] || 'path';
  document.querySelectorAll('.aio-nav a.it').forEach(a => a.classList.toggle('on', a.dataset.n === n));
  const me = document.querySelector('[data-me]');
  if (me) import('./xp.js').then(({ levelOf, xpMonth }) => import('./util.js').then(({ streak }) => {
    const s = store.get(), lv = levelOf(s.xp?.total || 0);
    me.innerHTML = `<b>${CONFIG.learner}</b> · Cấp ${lv.level}<div class="row"><span>🔥 <b>${streak(s.days)}</b> ngày liền</span><span><b>${xpMonth(s)}</b> XP tháng</span></div>`;
  }));
}
const LEARNING = new Set(['path', 'trans', 'video', 'hub', 'dict', 'reader', 'lvtest', 'phon', 'type', 'deep', 'flash', 'gram', 'vocab', 'grammar', 'placement', 'mic', 'speak', 'listen', 'exam', 'book']);
const root = document.getElementById('app');
let cleanup = null, current = 'home', token = 0;

async function render() {
  const [name = '', ...args] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  current = routes[name] ? name : 'home';
  if (cleanup) { try { cleanup(); } catch { /* bỏ qua */ } cleanup = null; }
  stopTTS();
  const my = ++token;
  const tabOf = { type: 'path', deep: 'path', flash: 'path', gram: 'path', trans: 'path', hub: 'path', video: 'home', xp: 'home', placement: 'home', mic: 'settings', writing: 'home', exam: 'home', book: CONFIG.tabs.includes('speak') ? 'speak' : 'home', grammar: CONFIG.tabs.includes('grammar') ? 'grammar' : 'home' };
  const tabNow = CONFIG.aio ? (t => ['home', 'path', 'vocab', 'video'].includes(t) ? t : 'menu')(navOf(current, args) === 'xp' ? 'menu' : navOf(current, args)) : (tabOf[current] || current);
  document.querySelectorAll('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.r === tabNow));
  document.body.classList.remove('nav-open');
  if (CONFIG.aio) aioChrome(current, args);
  // Mỗi màn dựng vào một khung riêng, xong mới gắn vào trang, để màn cũ tải chậm không đè màn mới
  const view = document.createElement('div');
  try {
    const c = await routes[current](view, args);
    if (my !== token) { c?.(); return; }
    cleanup = c || null;
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="card"><h3>Không tải được trang</h3><p class="muted small">${e.message}</p></div>`;
  }
  if (my !== token) return;
  root.replaceChildren(view);
  window.scrollTo(0, 0);
  if (CONFIG.aio) motionEnter(view, current);
}

// Tài khoản không xưng "em" (Phúc): đổi mọi chữ "em" trên màn hình thành cách xưng của tài khoản.
// Màn nào cũng dựng lại nội dung liên tục, nên theo dõi thay đổi thay vì sửa từng chuỗi.
if (CONFIG.xung !== 'em') {
  const fix = n => {
    if (n.nodeType === 3) { const t = xung(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; return; }
    if (n.nodeType !== 1 || /^(SCRIPT|STYLE|TEXTAREA|INPUT)$/.test(n.nodeName)) return;
    if (n.placeholder) n.placeholder = xung(n.placeholder);
    n.childNodes.forEach(fix);
  };
  new MutationObserver(ms => ms.forEach(m => m.type === 'characterData' ? fix(m.target) : m.addedNodes.forEach(fix)))
    .observe(root, { childList: true, subtree: true, characterData: true });
}
addEventListener('hashchange', () => { if (!root.querySelector('.lock')) render(); });

// Đếm phút học: chỉ tính khi đang ở màn học, trang đang mở và có thao tác trong 2 phút gần nhất
let lastAct = Date.now();
['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(ev => addEventListener(ev, () => { lastAct = Date.now(); }, { passive: true }));
setInterval(() => {
  if (document.visibilityState === 'visible' && LEARNING.has(current) && Date.now() - lastAct < 120000) store.addMinutes(0.5);
}, 30000);

const syncEl = document.getElementById('sync');
const LABEL = { ok: 'Đã đồng bộ', off: 'Chưa nối máy chủ', err: 'Mất kết nối, sẽ gửi lại', busy: 'Đang gửi…' };
store.onStatus(s => { syncEl.dataset.s = s; syncEl.textContent = LABEL[s]; });

// Tài khoản có mã PIN: mở khóa xong mới vào app và đồng bộ
unlock(root).then(() => {
  if (CONFIG.aio) applyMotion();
  render();
  store.pullState().then(changed => { if (changed) render(); store.flush(); });
  // Tải điểm Writing mới; có bài mới chấm thì vẽ lại màn Hôm nay để hiện thẻ báo
  const before = store.unseenGraded().length;
  store.fetchWritings().then(list => {
    if (current === 'home' && store.unseenGraded(list).length !== before) render();
  }).catch(() => {});
});
