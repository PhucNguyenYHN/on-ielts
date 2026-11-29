// Gõ câu (hồ sơ CONFIG.aio): mỗi bài đi từ từ → cụm → câu. Ô gõ chia theo từng từ, Enter để chấm:
// từ đúng xanh và khóa lại, từ sai đỏ để sửa riêng. Ba chế độ: gõ, nghe rồi gõ, nghe rồi nói.
import * as store from '../store.js';
import { storeKey } from '../config.js';
import { esc, mmss } from '../util.js';
import { say, stop, audioPrefs, setAudioPrefs } from '../tts.js';
import { sttSupport, sttError, listen, compare } from '../speech.js';
import { confetti } from '../fx.js';
import { addXP } from '../xp.js';
import { loadPath, saveLesson, nextLessons } from '../path.js';
import { lessonHref } from './path.js';

const OKEY = storeKey('aio.type.opts');
const MODES = { type: ['Mặc định', 'Nghe phát âm rồi gõ lại'], listen: ['Luyện nghe', 'Ẩn nghĩa, nghe rồi viết lại'], speak: ['Luyện nghe & nói', 'Ẩn nghĩa, nghe rồi nói lại'] };
const LEVELS = { basic: ['Cơ bản', 'Từ vựng → cụm từ → câu hoàn chỉnh'], mid: ['Trung cấp', 'Từ vựng → câu hoàn chỉnh'], adv: ['Nâng cao', 'Chỉ câu hoàn chỉnh'] };
const KIND = { w: 'Từ vựng', p: 'Cụm từ', s: 'Câu' };

function getOpts() {
  let o = {};
  try { o = JSON.parse(localStorage.getItem(OKEY)) || {}; } catch { /* bỏ qua */ }
  return { mode: 'type', level: 'basic', auto: true, ipa: true, ...o };
}
const setOpts = o => { try { localStorage.setItem(OKEY, JSON.stringify(o)); } catch { /* bỏ qua */ } };

// Tách một từ hiển thị thành dấu câu đầu, phần chữ, dấu câu cuối
const split = tok => { const m = tok.match(/^([^A-Za-z0-9']*)(.*?)([^A-Za-z0-9']*)$/); return { pre: m[1], core: m[2], post: m[3] }; };
const eq = (a, b) => {
  const n = x => String(x).toLowerCase().replace(/[’‘`]/g, "'").replace(/[^a-z0-9'-]/g, '');
  return n(a) === n(b) && n(a) !== '';
};

export default async function typeScreen(view, [id]) {
  const P = await loadPath();
  const lesson = P.lessonOf(id);
  if (!lesson || lesson.type !== 'type') { view.innerHTML = '<div class="card"><h3>Không tìm thấy bài</h3><a class="btn" href="#/path">Về Lộ trình</a></div>'; return; }
  let cleanup = () => {};
  chooser();
  return () => cleanup();

  // ---- Chọn cách học ----
  function chooser() {
    const o = getOpts();
    const opt = (group, key, [name, desc]) => `<button class="aio-opt ${o[group] === key ? 'on' : ''}" data-g="${group}" data-k="${key}"><b>${name}</b><span>${desc}</span></button>`;
    view.innerHTML = `<a class="btn ghost" href="#/path">← Lộ trình</a>
      <div class="card"><p class="eyebrow">${esc(lesson.chapter.title)} · Gõ câu</p><h2 style="margin:4px 0">${esc(lesson.title)}</h2>
        <p class="meta">${lesson.items.length} mục, đi từ từ đến cụm rồi câu.</p></div>
      <div class="card"><h3>Chọn cách học</h3>
        <div class="aio-2col"><div><p class="eyebrow">Chế độ học</p>${Object.entries(MODES).map(([k, v]) => opt('mode', k, v)).join('')}</div>
        <div><p class="eyebrow">Độ khó</p>${Object.entries(LEVELS).map(([k, v]) => opt('level', k, v)).join('')}</div></div>
        ${!sttSupport() ? '<p class="muted small">Trình duyệt này không nhận giọng nói, chế độ nghe & nói sẽ chuyển sang gõ.</p>' : ''}
        <button class="btn block" data-start>Bắt đầu →</button></div>`;
    view.querySelectorAll('.aio-opt').forEach(b => { b.onclick = () => { o[b.dataset.g] = b.dataset.k; setOpts(o); chooser(); }; });
    view.querySelector('[data-start]').onclick = () => run(getOpts());
  }

  // ---- Làm bài ----
  function run(o) {
    const items = lesson.items.filter(it => o.level === 'basic' || (o.level === 'mid' ? it.k !== 'p' : it.k === 's'));
    const speakMode = o.mode === 'speak' && sttSupport();
    const lang = store.get().prefs?.accent || 'en-GB';
    let i = 0, combo = 0, best = 0, firstOK = 0, answered = 0, solved = false, wrongOnce = false;
    const t0 = Date.now();
    let rec = null, lastDown = '';

    const play = () => { stop(); say(items[i].en, { lang }); };
    const acc = () => answered ? Math.round(firstOK / answered * 100) : null;

    function frame() {
      const it = items[i];
      solved = false; wrongOnce = false;
      const hideVi = o.mode !== 'type';
      const toks = it.en.split(/\s+/).map(split);
      view.innerHTML = `<div class="aio-top">
          <a class="btn ghost" href="#/path" data-leave>← Lộ trình</a>
          <div class="aio-title"><span class="muted small">${esc(lesson.chapter.title)}</span><b>${esc(lesson.title)}</b></div>
          <span class="badge">Câu ${i + 1}/${items.length}</span><span class="badge" data-clock>${mmss((Date.now() - t0) / 1000)}</span>
          <button class="btn ghost" data-gear title="Cài đặt">⚙</button></div>
        <div class="bar"><i style="width:${i / items.length * 100}%"></i></div>
        <div class="aio-stats"><span class="aio-ball hot"><b>${combo}</b>COMBO</span><span class="aio-ball"><b>${acc() == null ? '–' : acc() + '%'}</b>CHÍNH XÁC</span></div>
        <div class="card aio-stage">
          <span class="badge">${KIND[it.k]}</span>
          <div class="aio-vi" ${hideVi ? 'hidden' : ''}>${esc(it.vi)}</div>
          <div class="aio-slots">${toks.map((t, k) => `${esc(t.pre)}${speakMode
            ? `<span class="aio-mask" data-k="${k}" style="min-width:${Math.max(2, t.core.length) * 0.62}em"></span>`
            : `<input class="aio-slot" data-k="${k}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" style="width:${Math.max(2, t.core.length) * 0.66 + 0.6}em">`}${esc(t.post)}`).join(' ')}</div>
          ${speakMode ? `<button class="rec-big" data-mic>🎙 Bấm rồi nói lại câu</button>` : ''}
          <div class="aio-msg" data-msg>${o.mode === 'type' ? 'Nghe câu tiếng Anh rồi gõ lại, có thể xem nghĩa tiếng Việt.' : speakMode ? 'Nghe rồi nói lại. Máy nghe ra đúng từng từ là đạt.' : 'Nghe rồi gõ lại. Nghĩa sẽ hiện khi xong.'}</div>
        </div>
        <div class="aio-keys">
          <button data-play><kbd>Ctrl</kbd> Phát âm</button>
          <button data-reveal><kbd>Alt</kbd> Hiện đáp án</button>
          <button data-reset><kbd>Ctrl</kbd><kbd>Alt</kbd> Làm lại</button>
          <button data-enter class="main"><kbd>Enter</kbd> <span>${speakMode ? 'Tiếp tục' : 'Kiểm tra'}</span></button>
        </div>
        <div data-panel></div>`;
      const slots = [...view.querySelectorAll('.aio-slot')];
      slots.forEach((inp, k) => {
        inp.addEventListener('keydown', e => {
          if (e.key === ' ') { e.preventDefault(); if (inp.value.trim()) focusSlot(k + 1); }
          else if (e.key === 'Backspace' && !inp.value) { e.preventDefault(); focusSlot(k - 1, true); }
        });
        inp.addEventListener('input', () => {
          inp.classList.remove('bad');
          if (/\s/.test(inp.value)) { // dán hoặc gõ trên điện thoại: chia sang các ô sau
            const parts = inp.value.split(/\s+/);
            inp.value = parts.shift();
            let j = k;
            for (const p of parts) { j++; if (!slots[j]) break; if (!slots[j].readOnly) slots[j].value = p; }
            focusSlot(Math.min(j, slots.length - 1), true);
          }
        });
      });
      view.querySelector('[data-play]').onclick = play;
      view.querySelector('[data-reveal]').onclick = reveal;
      view.querySelector('[data-reset]').onclick = reset;
      view.querySelector('[data-enter]').onclick = enter;
      view.querySelector('[data-gear]').onclick = panel;
      view.querySelector('[data-mic]')?.addEventListener('click', mic);
      view.querySelector('[data-leave]').onclick = e => { if (i > 0 && !confirm('Rời bài học? Tiến độ của lượt này chưa được lưu.')) e.preventDefault(); };
      if (o.auto) play();
      focusSlot(0);
    }

    function focusSlot(k, end) {
      const slots = [...view.querySelectorAll('.aio-slot')];
      let j = Math.max(0, Math.min(k, slots.length - 1));
      while (slots[j]?.readOnly && j < slots.length - 1) j++;
      const s = slots[j];
      if (!s) return;
      s.focus();
      if (end) s.setSelectionRange(s.value.length, s.value.length);
    }

    function check() {
      const it = items[i];
      const toks = it.en.split(/\s+/).map(split);
      const slots = [...view.querySelectorAll('.aio-slot')];
      if (!slots.some(s => s.value.trim())) return;
      let allOK = true, firstBad = -1;
      slots.forEach((s, k) => {
        const ok = eq(s.value, toks[k].core);
        s.classList.toggle('ok', ok); s.classList.toggle('bad', !ok);
        if (ok) { s.readOnly = true; s.value = toks[k].core; } // bỏ dấu câu người học gõ thừa, dấu câu đã in sẵn
        else { allOK = false; if (firstBad < 0) firstBad = k; }
      });
      if (allOK) return solve();
      miss();
      msg('<b class="bad-t">Sai, thử lại.</b> Sửa các ô đỏ rồi bấm Enter.');
      const b = slots[firstBad]; b.focus(); b.select();
    }

    function miss() { if (!wrongOnce) { wrongOnce = true; combo = 0; } }
    const msg = h => { view.querySelector('[data-msg]').innerHTML = h; };

    function solve(revealed = false) {
      const it = items[i];
      solved = true;
      answered++;
      const first = !wrongOnce && !revealed;
      if (first) { firstOK++; combo++; best = Math.max(best, combo); } else combo = 0;
      store.logAttempt({ item: `${lesson.id}#${lesson.items.indexOf(it)}`, skill: speakMode ? 'S' : 'V', type: `T-${it.k}`, correct: first });
      addXP(store, first ? 2 : revealed ? 0 : 1);
      const showIpa = o.ipa && it.k === 'w';
      view.querySelector('.aio-slots').innerHTML = showIpa
        ? `<span class="aio-word">${it.i ? `<small>/${esc(it.i)}/</small>` : ''}<b>${esc(it.en)}</b>${it.p ? `<small>${esc(it.p)}</small>` : ''}</span>`
        : `<b class="aio-done">${esc(it.en)}</b>`;
      view.querySelector('.aio-vi').hidden = false;
      view.querySelector('[data-mic]')?.remove();
      view.querySelector('[data-enter] span').textContent = 'Tiếp tục';
      view.querySelector('.aio-stats').innerHTML = `<span class="aio-ball hot"><b>${combo}</b>COMBO</span><span class="aio-ball"><b>${acc()}%</b>CHÍNH XÁC</span>`;
      msg(first ? '<b class="good-t">Đúng rồi!</b> Enter để sang mục sau.' : revealed ? 'Đáp án ở trên. Đọc to một lần rồi sang mục sau.' : '<b class="good-t">Đã sửa đúng.</b> Enter để sang mục sau.');
      if (first && combo && combo % 5 === 0) confetti(30);
      if (o.mode !== 'type' && o.auto) play();
      view.querySelector('[data-enter]').focus();
    }

    function reveal() {
      if (solved) return;
      const toks = items[i].en.split(/\s+/).map(split);
      view.querySelectorAll('.aio-slot').forEach((s, k) => { s.value = toks[k].core; });
      solve(true);
    }

    function reset() {
      if (solved) return;
      view.querySelectorAll('.aio-slot').forEach(s => { s.value = ''; s.readOnly = false; s.classList.remove('ok', 'bad'); });
      view.querySelectorAll('.aio-mask').forEach(m => { m.textContent = ''; m.className = 'aio-mask'; });
      focusSlot(0);
    }

    function enter() {
      if (solved) { i++; return i < items.length ? frame() : finish(); }
      if (speakMode) return mic();
      check();
    }

    // Nghe & nói: máy nghe rồi so từng từ, từ đọc ra được hiện xanh
    async function mic() {
      const btn = view.querySelector('[data-mic]');
      if (!btn) return;
      if (rec) { const r = rec; rec = null; btn.textContent = '…'; const { text, error } = await r.stop(); return judge(text, error); }
      stop();
      btn.textContent = '■ Đang nghe… bấm để dừng'; btn.classList.add('on');
      let timer = 0;
      rec = listen({ lang: 'en-US', onText: t => { if (compare(items[i].en, t).score === 1) { clearTimeout(timer); timer = setTimeout(() => rec && mic(), 400); } }, onError: e => msg(esc(sttError(e))) });
      timer = setTimeout(() => rec && mic(), 9000);
    }
    function judge(text, error) {
      const btn = view.querySelector('[data-mic]');
      if (btn) { btn.textContent = '🎙 Nói lại'; btn.classList.remove('on'); }
      if (!text) return msg(esc(sttError(error || 'no-speech')));
      const c = compare(items[i].en, text);
      view.querySelectorAll('.aio-mask').forEach((m, k) => { const w = c.words[k]; m.textContent = w.ok ? split(w.w).core : ''; m.className = 'aio-mask ' + (w.ok ? 'ok' : 'bad'); });
      if (c.score === 1) return solve();
      miss();
      msg(`<b class="bad-t">Máy nghe thành:</b> <i>${esc(text)}</i>. Các ô đỏ là từ chưa nghe ra. Bấm Ctrl nghe lại rồi nói chậm, rõ.`);
    }

    function panel() {
      const box = view.querySelector('[data-panel]');
      if (box.innerHTML) { box.innerHTML = ''; return; }
      const sp = audioPrefs().speed;
      box.innerHTML = `<div class="card"><h3>Cài đặt luyện tập</h3>
        <p class="eyebrow">Tốc độ phát</p><div class="seg">${[0.8, 1, 1.2].map(v => `<button class="${Math.abs(sp - v) < 0.01 ? 'on' : ''}" data-sp="${v}">${v}×</button>`).join('')}</div>
        <label class="aio-sw"><input type="checkbox" data-o="auto" ${o.auto ? 'checked' : ''}> Tự động phát âm</label>
        <label class="aio-sw"><input type="checkbox" data-o="ipa" ${o.ipa ? 'checked' : ''}> Phiên âm, loại từ</label></div>`;
      box.querySelectorAll('[data-sp]').forEach(b => { b.onclick = () => { setAudioPrefs({ speed: +b.dataset.sp }); box.innerHTML = ''; panel(); }; });
      box.querySelectorAll('[data-o]').forEach(c => { c.onchange = () => { o[c.dataset.o] = c.checked; setOpts(o); }; });
    }

    function finish() {
      clearInterval(clock);
      const a = acc() ?? 0, secs = (Date.now() - t0) / 1000;
      saveLesson(store, lesson.id, a);
      addXP(store, 10);
      const [nx] = nextLessons(store.get(), P.lessons);
      view.innerHTML = `<div class="card result-big pass"><h2>Xong bài 🎉</h2><p class="meta">${esc(lesson.title)}</p>
        <div class="kpis"><div class="kpi"><b>${a}%</b><span>Đúng lần đầu</span></div><div class="kpi"><b>${best}</b><span>Combo dài nhất</span></div><div class="kpi"><b>${mmss(secs)}</b><span>Thời gian</span></div></div>
        <div class="row" style="justify-content:center;margin-top:12px">${nx ? `<a class="btn" href="${lessonHref(nx)}">Bài tiếp: ${esc(nx.title)} →</a>` : ''}
          <button class="btn ghost" data-again>Làm lại</button><a class="btn ghost" href="#/path">Về Lộ trình</a></div></div>`;
      view.querySelector('[data-again]').onclick = () => { cleanup(); chooser(); };
      confetti(a >= 80 ? 100 : 40);
    }

    // Phím tắt: Enter kiểm tra/tiếp; Ctrl (nhấn riêng) phát âm; Alt (nhấn riêng) hiện đáp án; Ctrl+Alt làm lại
    const onDown = e => {
      if (e.key === 'Enter') { e.preventDefault(); enter(); lastDown = ''; return; }
      if (e.ctrlKey && e.altKey && (e.key === 'Control' || e.key === 'Alt')) { e.preventDefault(); reset(); lastDown = 'combo'; return; }
      lastDown = e.key;
    };
    const onUp = e => {
      if (e.key === 'Control' && lastDown === 'Control') { play(); }
      if (e.key === 'Alt' && lastDown === 'Alt') { e.preventDefault(); reveal(); }
      lastDown = '';
    };
    document.addEventListener('keydown', onDown);
    document.addEventListener('keyup', onUp);
    const clock = setInterval(() => { const c = view.querySelector('[data-clock]'); if (c) c.textContent = mmss((Date.now() - t0) / 1000); }, 1000);
    cleanup = () => { document.removeEventListener('keydown', onDown); document.removeEventListener('keyup', onUp); clearInterval(clock); rec?.stop(); stop(); };
    frame();
  }
}
