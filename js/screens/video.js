// Video (hồ sơ CONFIG.aio). #/video: danh sách video của người học + ô dán link YouTube.
// #/video/<mã>/<chế độ>: dictation (chép chính tả), shadow (nhại giọng), quiz (hiểu nội dung), subs (phụ đề song ngữ).
// Phụ đề lấy lúc dùng qua máy chủ (Apps Script đọc YouTube + Google Dịch), lưu đệm trên máy; lấy không được thì dán tay.
import * as store from '../store.js';
import { storeKey } from '../config.js';
import { esc, mmss, loadContent } from '../util.js';
import { sttSupport, sttError, listen, compare } from '../speech.js';
import { addXP } from '../xp.js';
import { confetti } from '../fx.js';
import { words } from './trans.js';

const MODES = { dictation: ['🎧', 'Dictation'], shadow: ['🎙', 'Shadowing'], quiz: ['☑', 'Quiz'], subs: ['💬', 'Subtitles'] };
const subKey = vid => storeKey('aio.subs.' + vid);
const vidOf = s => (String(s).match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/) || String(s).match(/^([\w-]{11})$/) || [])[1];

export default async function video(view, [vid, mode = 'dictation']) {
  if (!vid) return list(view);
  return player(view, vid, MODES[mode] ? mode : 'dictation');
}

async function list(view) {
  // Bỏ video trùng (có thể sinh ra khi đồng bộ giữa các máy): giữ bản có tiến độ nhiều nhất
  const seen = new Map();
  for (const v of store.get().videos || []) { const o = seen.get(v.vid); if (!o || (v.done || 0) > (o.done || 0)) seen.set(v.vid, { ...o, ...v }); }
  const vs = [...seen.values()];
  if (vs.length !== (store.get().videos || []).length) store.update(s => { s.videos = vs; });
  const lib = await loadContent('videos').catch(() => ({ groups: [] }));
  const mine = new Set(vs.map(v => v.vid));
  // Gợi ý: không lặp lại video đã nằm trong "Video của tôi", bỏ video trùng giữa các nhóm
  const shown = new Set(mine);
  const groups = (lib.groups || []).map(g => ({ ...g, items: g.items.filter(v => !shown.has(v.vid) && shown.add(v.vid)) })).filter(g => g.items.length);
  view.innerHTML = `<div class="aio-hub-head"><p class="eyebrow">Video luyện tập</p><h1>Video.</h1>
      <p>Dán link YouTube có phụ đề tiếng Anh. Mỗi video học được 4 cách: chép chính tả, nhại giọng, quiz hiểu nội dung, xem phụ đề song ngữ.</p>
      <div class="row" style="margin-top:12px"><input class="aio-in" data-url placeholder="Dán link YouTube, ví dụ https://www.youtube.com/watch?v=…" style="flex:1;min-width:240px">
        <button class="btn" data-add>Thêm video</button></div><p class="small" data-msg></p></div>
    ${vs.length ? `<div class="aio-vids">${vs.map(v => `<a class="aio-vid" href="#/video/${v.vid}/dictation"><img src="https://i.ytimg.com/vi/${v.vid}/mqdefault.jpg" alt="" loading="lazy">
      <div>${esc(v.title || v.vid)}<br><span class="muted small">${v.done ? `${v.done}/${v.n || '?'} câu đã chép` : 'Chưa học'}</span></div></a>`).join('')}</div>`
      : '<div class="card"><p class="muted">Chưa có video nào. Chọn một video gợi ý bên dưới, hoặc dán link video hội thoại ngắn 2–5 phút có phụ đề tiếng Anh do người làm.</p></div>'}
    ${groups.map(g => `<h2 class="aio-vhead">${esc(g.title)} <span class="badge">${esc(g.level || '')}</span></h2>
      <div class="aio-vids">${g.items.map(v => `<a class="aio-vid" href="#/video/${v.vid}/dictation" data-pick="${v.vid}"><img src="https://i.ytimg.com/vi/${v.vid}/mqdefault.jpg" alt="" loading="lazy">
        <div>${esc(v.title)}<br><span class="muted small">${esc(v.ch || '')}${v.min ? ` · ${v.min} phút` : ''}${v.cc ? ' · có phụ đề chuẩn' : ''}</span>${v.note ? `<br><span class="muted small" style="font-weight:400">${esc(v.note)}</span>` : ''}</div></a>`).join('')}</div>`).join('')}`;
  const libBy = Object.fromEntries(groups.flatMap(g => g.items).map(v => [v.vid, v]));
  view.querySelectorAll('[data-pick]').forEach(a => a.addEventListener('click', () => {
    const v = libBy[a.dataset.pick];
    store.update(s => { if (!(s.videos || []).some(x => x.vid === v.vid)) s.videos = [{ vid: v.vid, title: v.title, ts: Date.now() }, ...(s.videos || [])]; });
  }));
  const add = async () => {
    const id = vidOf(view.querySelector('[data-url]').value.trim());
    const msg = view.querySelector('[data-msg]');
    if (!id) { msg.textContent = 'Link chưa đúng dạng YouTube.'; return; }
    let title = id;
    try { const r = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`); if (r.ok) title = (await r.json()).title; } catch { /* để mã video */ }
    store.update(s => { s.videos = [{ vid: id, title, ts: Date.now() }, ...(s.videos || []).filter(v => v.vid !== id)]; });
    location.hash = `#/video/${id}/dictation`;
  };
  view.querySelector('[data-add]').onclick = add;
  view.querySelector('[data-url]').onkeydown = e => { if (e.key === 'Enter') add(); };
}

// ---- YouTube IFrame API ----
let ytReady = null;
function yt() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  return ytReady ||= new Promise(res => {
    window.onYouTubeIframeAPIReady = () => res(window.YT);
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s);
  });
}

// Phụ đề dán tay: chấp nhận dạng chép từ "Hiện bản chép lời" của YouTube (mốc thời gian một dòng, chữ dòng sau, hoặc cùng dòng) hoặc SRT
export function parseTranscript(txt) {
  const out = [];
  const ts = t => t.split(':').map(Number).reduce((a, b) => a * 60 + b, 0);
  const lines = String(txt).replace(/\r/g, '').split('\n').map(x => x.trim()).filter(Boolean);
  let cur = null;
  for (const ln of lines) {
    const srt = ln.match(/^(\d{1,2}:\d{2}:\d{2})[,.]\d+\s*-->/);
    const m = srt ? [null, srt[1], ''] : ln.match(/^((?:\d{1,2}:)?\d{1,2}:\d{2})\s*(.*)$/);
    if (/^\d+$/.test(ln)) continue; // số thứ tự SRT
    if (m) { cur = { s: ts(m[1]), t: m[2] || '' }; out.push(cur); }
    else if (cur) cur.t = (cur.t + ' ' + ln).trim();
  }
  const res = out.filter(x => x.t && !/^\[.*\]$/.test(x.t));
  res.forEach((x, k) => { x.d = Math.max(1, (res[k + 1]?.s ?? x.s + 4) - x.s); });
  return res;
}

async function getSubs(vid) {
  try { const c = JSON.parse(localStorage.getItem(subKey(vid)) || 'null'); if (c?.length) return c; } catch { /* bỏ qua */ }
  if (!store.apiOn()) return [];
  try {
    const r = await store.api({ action: 'subs', vid });
    // bỏ dòng chỉ có nhạc/tiếng động như [♪♪♪], [Applause]; bỏ ký hiệu ♪
    const ls = (r.lines || []).map(l => ({ ...l, t: l.t.replace(/[♪♫]/g, '').trim(), vi: (l.vi || '').replace(/[♪♫]/g, '').trim() })).filter(l => l.t && !/^\[.*\]$/.test(l.t));
    if (ls.length) { localStorage.setItem(subKey(vid), JSON.stringify(ls)); return ls; }
  } catch { /* máy chủ chưa có lệnh hoặc YouTube chặn */ }
  return [];
}
async function saveSubs(vid, lines) {
  if (store.apiOn() && lines.some(l => !l.vi)) {
    try { const r = await store.api({ action: 'translate', lines: lines.map(l => l.t) }); lines.forEach((l, k) => { l.vi = r.vi?.[k] || ''; }); } catch { /* để trống nghĩa */ }
  }
  localStorage.setItem(subKey(vid), JSON.stringify(lines));
  return lines;
}

async function player(view, vid, mode) {
  const meta = (store.get().videos || []).find(v => v.vid === vid) || { vid, title: vid };
  view.innerHTML = `<div class="aio-top"><a class="btn ghost" href="#/video">← Video</a>
      <div class="aio-title"><span class="muted small">Video luyện tập</span><b>${esc(meta.title)}</b></div>
      <div class="aio-modes">${Object.entries(MODES).map(([k, [ic, t]]) => `<button class="${k === mode ? 'on' : ''}" data-mode="${k}">${ic} ${t}</button>`).join('')}</div></div>
    <div class="aio-vwrap"><div><div class="card" style="padding:10px"><div class="aio-player"><div id="ytp"></div></div>
        <div class="row" style="margin-top:8px;gap:6px"><button class="btn ghost" data-prev>⏮</button><button class="btn ghost" data-replay>↻ Nghe lại câu</button><button class="btn ghost" data-nextl>⏭</button>
          <span style="flex:1"></span>${[0.75, 1, 1.25].map(r => `<button class="btn ghost" data-rate="${r}">${r}x</button>`).join('')}</div></div>
      <div class="card" data-work><p class="muted">Đang tải phụ đề…</p></div></div>
      <div class="card" data-right></div></div>`;
  view.querySelectorAll('[data-mode]').forEach(b => { b.onclick = () => { location.hash = `#/video/${vid}/${b.dataset.mode}`; }; });

  let lines = await getSubs(vid);
  const Y = await yt();
  let P = null, cur = 0, stopAt = 0, tick = 0, auto = true, rec = null, alive = true;
  P = new Y.Player(view.querySelector('#ytp'), { videoId: vid, playerVars: { rel: 0, modestbranding: 1, cc_load_policy: 0, playsinline: 1 } });
  tick = setInterval(() => {
    if (!P?.getCurrentTime) return;
    const t = P.getCurrentTime();
    if (stopAt && t >= stopAt) { P.pauseVideo(); stopAt = 0; }
    if (mode === 'subs' && lines.length) {
      const k = lines.findLastIndex(l => l.s <= t + 0.2);
      if (k >= 0 && k !== cur) { cur = k; mark(); }
    }
  }, 150);
  const playLine = k => { const l = lines[k]; if (!l || !P?.seekTo) return; P.seekTo(l.s, true); P.playVideo(); stopAt = mode === 'subs' ? 0 : l.s + l.d + 0.15; };
  view.querySelector('[data-replay]').onclick = () => playLine(cur);
  view.querySelector('[data-prev]').onclick = () => { if (cur > 0) { cur--; render(); playLine(cur); } };
  view.querySelector('[data-nextl]').onclick = () => { if (cur < lines.length - 1) { cur++; render(); playLine(cur); } };
  view.querySelectorAll('[data-rate]').forEach(b => { b.onclick = () => P?.setPlaybackRate?.(+b.dataset.rate); });

  const prog = () => (store.get().vprog || {})[vid] || { done: [] };
  const setDone = k => store.update(s => {
    const p = ((s.vprog ||= {})[vid] ||= { done: [] });
    if (!p.done.includes(k)) p.done.push(k);
    const v = (s.videos || []).find(x => x.vid === vid); if (v) { v.done = p.done.length; v.n = lines.length; }
  });

  const work = () => view.querySelector('[data-work]');
  const right = () => view.querySelector('[data-right]');

  if (!lines.length) pasteBox();
  else {
    if (mode !== 'quiz') cur = Math.min(prog().done.length ? Math.max(...prog().done) + 1 : 0, lines.length - 1);
    render();
  }

  function pasteBox() {
    work().innerHTML = `<p><b>Chưa lấy được phụ đề tự động.</b> Trên YouTube, bấm “…Thêm” dưới video → “Hiện bản chép lời”, chọn hết rồi chép, dán vào đây (hoặc dán tệp SRT).</p>
      <textarea class="aio-tin" data-paste placeholder="0:01&#10;Hello, everyone…&#10;0:04&#10;…"></textarea><button class="btn" data-use>Dùng phụ đề này</button> <span class="small" data-pm></span>`;
    right().innerHTML = '<p class="muted small">Phụ đề chỉ lưu trên máy này, không đưa lên kho mã công khai.</p>';
    view.querySelector('[data-use]').onclick = async () => {
      const ls = parseTranscript(view.querySelector('[data-paste]').value);
      if (ls.length < 2) { view.querySelector('[data-pm]').textContent = 'Không đọc được mốc thời gian. Kiểm tra lại nội dung dán.'; return; }
      view.querySelector('[data-pm]').textContent = 'Đang dịch nghĩa…';
      lines = await saveSubs(vid, ls);
      cur = 0; render();
    };
  }

  function mark() {
    right().querySelectorAll('.aio-sub').forEach((el, k) => el.classList.toggle('on', k === cur));
    right().querySelector('.aio-sub.on')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function subsList(masked) {
    const done = prog().done;
    return `<div class="row" style="justify-content:space-between"><span><b>${done.length}</b> / ${lines.length} câu ${mode === 'shadow' ? 'đã nói' : 'đã chép'}</span>
        <span class="badge">${Math.round(done.length / lines.length * 100)}% xong</span></div>
      <label class="aio-sw small"><input type="checkbox" data-vi checked> Bản dịch</label>
      <div class="aio-subs">${lines.map((l, k) => {
        const hide = masked && !done.includes(k);
        return `<div class="aio-sub ${k === cur ? 'on' : ''} ${done.includes(k) ? 'done' : ''}" data-k="${k}">${hide ? l.t.split(' ').map(w => `<span class="mask" style="width:${Math.max(10, w.length * 7)}px"></span>`).join('')
          : esc(l.t)}${l.vi && !hide ? `<div class="vi">${esc(l.vi)}</div>` : ''}</div>`;
      }).join('')}</div>`;
  }
  function bindList() {
    right().querySelectorAll('.aio-sub').forEach(el => { el.onclick = () => { cur = +el.dataset.k; render(); playLine(cur); }; });
    right().querySelector('[data-vi]').onchange = e => right().querySelectorAll('.vi').forEach(v => { v.hidden = !e.target.checked; });
  }

  function render() {
    if (mode === 'quiz') return quiz();
    right().innerHTML = subsList(mode === 'dictation');
    bindList(); mark();
    const l = lines[cur];
    if (mode === 'subs') {
      work().innerHTML = `<p class="muted small">Bấm một câu bên phải để tua tới đó. Phụ đề chạy theo video.</p><p class="aio-q">${esc(l.t)}</p><p class="muted">${esc(l.vi || '')}</p>`;
      return;
    }
    const n = l.t.split(/\s+/).length;
    const proper = [...new Set(l.t.split(/\s+/).slice(1).map(w => w.replace(/[^\w'-]/g, '')).filter(w => /^[A-Z][a-z]/.test(w)))];
    if (mode === 'dictation') {
      work().innerHTML = `<div class="row" style="justify-content:space-between"><b>Câu ${cur + 1}/${lines.length}</b><span class="muted small">${n} từ, ${Math.round(l.d)} giây</span>
          <label class="aio-sw small"><input type="checkbox" data-auto ${auto ? 'checked' : ''}> Tự sang câu</label></div>
        <input class="aio-in" data-in autocomplete="off" spellcheck="false" placeholder="Nghe rồi gõ lại cả câu, Enter để chấm (Ctrl: nghe lại)" style="width:100%;margin:10px 0">
        <div data-fb></div>
        ${l.vi ? `<p class="small muted">Nghĩa: ${esc(l.vi)}</p>` : ''}
        ${proper.length ? `<p class="small">Danh từ riêng: ${proper.map(p => `<span class="badge">${esc(p)}</span>`).join(' ')}</p>` : ''}
        <div class="row"><button class="btn ghost" data-showall>👁 Hiện cả câu</button><button class="btn" data-ok>Kiểm tra</button></div>`;
      const inp = work().querySelector('[data-in]');
      inp.focus();
      work().querySelector('[data-auto]').onchange = e => { auto = e.target.checked; };
      const check = () => {
        const target = words(l.t), got = words(inp.value);
        const ok = target.map((w, k) => got[k] === w);
        const all = ok.every(Boolean) && got.length === target.length;
        work().querySelector('[data-fb]').innerHTML = `<p class="aio-diff">${l.t.split(/\s+/).map((w, k) => ok[k] ? `<span class="good-t">${esc(w)}</span>` : `<u>${'_'.repeat(Math.max(2, w.length))}</u>`).join(' ')}</p>`;
        if (all) { solved(); }
      };
      const solved = () => {
        const first = !prog().done.includes(cur);
        setDone(cur); if (first) addXP(store, 1);
        work().querySelector('[data-fb]').innerHTML = `<p><b class="good-t">Đúng!</b> ${esc(l.t)}</p>`;
        right().innerHTML = subsList(true); bindList(); mark();
        if (auto && cur < lines.length - 1) setTimeout(() => { if (!alive) return; cur++; render(); playLine(cur); }, 900);
        else if (cur >= lines.length - 1) { confetti(60); }
      };
      inp.onkeydown = e => {
        if (e.key === 'Enter') { e.preventDefault(); check(); }
        else if (e.key === 'Control') { e.preventDefault(); playLine(cur); }
      };
      work().querySelector('[data-ok]').onclick = check;
      work().querySelector('[data-showall]').onclick = () => { work().querySelector('[data-fb]').innerHTML = `<p>${esc(l.t)}</p>`; };
      return;
    }
    // shadowing
    work().innerHTML = `<div class="row" style="justify-content:space-between"><b>Câu ${cur + 1}/${lines.length}</b><span class="muted small">Nghe câu mẫu rồi nói theo ngay</span></div>
      <p class="aio-q" data-target>${esc(l.t)}</p>${l.vi ? `<p class="muted small">${esc(l.vi)}</p>` : ''}
      <div class="row"><button class="btn ghost" data-model>▶ Nghe mẫu</button><button class="btn" data-mic>${sttSupport() ? '🎙 Nói theo' : 'Máy không nhận giọng nói'}</button>
        <button class="btn ghost" data-skipl>Câu tiếp theo →</button></div><div data-fb></div>`;
    work().querySelector('[data-model]').onclick = () => playLine(cur);
    work().querySelector('[data-skipl]').onclick = () => { if (cur < lines.length - 1) { cur++; render(); playLine(cur); } };
    const btn = work().querySelector('[data-mic]');
    if (!sttSupport()) btn.disabled = true;
    btn.onclick = async () => {
      if (rec) { const r = rec; rec = null; btn.textContent = '…'; const { text, error } = await r.stop(); judge(text, error); return; }
      P?.pauseVideo?.();
      btn.textContent = '■ Đang nghe… bấm để dừng';
      rec = listen({ lang: 'en-US', onError: e => { work().querySelector('[data-fb]').textContent = sttError(e); } });
    };
    const judge = (text, error) => {
      btn.textContent = '🎙 Nói lại';
      const fb = work().querySelector('[data-fb]');
      if (!text) { fb.textContent = sttError(error || 'no-speech'); return; }
      const c = compare(l.t, text);
      work().querySelector('[data-target]').innerHTML = c.words.map(w => `<span class="${w.ok ? 'good-t' : 'bad-t'}">${esc(w.w)}</span>`).join(' ');
      const pct = Math.round(c.score * 100);
      fb.innerHTML = `<p><b>${pct}%</b> từ khớp. Máy nghe thành: <i>${esc(text)}</i></p>`;
      if (pct >= 80) { const first = !prog().done.includes(cur); setDone(cur); if (first) addXP(store, 1); right().innerHTML = subsList(false); bindList(); mark(); }
    };
  }

  async function quiz() {
    right().innerHTML = subsList(false); bindList();
    work().innerHTML = '<p class="muted">Đang lấy quiz…</p>';
    let r = null;
    try {
      r = await store.api({ action: 'vquiz', vid });
      if (!r.quiz && !r.queued) r = await store.api({ action: 'vquiz', vid, title: meta.title, lines: lines.map(l => `[${Math.round(l.s)}] ${l.t}`).join('\n') });
    } catch (e) { r = { error: e.message }; }
    if (!alive) return;
    if (!r?.quiz) {
      work().innerHTML = r?.error ? `<p>Chưa nối được máy chủ: ${esc(r.error)}</p>`
        : '<p><b>Quiz đang được tạo.</b> AI sẽ soạn 5 câu hỏi cho video này trong lượt chấm tối nay (22h); sáng mai mở lại là có.</p>';
      return;
    }
    const Q = r.quiz.questions;
    const pick = {};
    const draw = (submitted) => {
      const n = Object.keys(pick).length, right = Q.filter((q, k) => pick[k] === q.a).length;
      work().innerHTML = `<div class="row" style="justify-content:space-between"><b>${submitted ? `${right}/${Q.length} câu đúng · ${Math.round(right / Q.length * 100)}%` : `${n}/${Q.length} đã chọn`}</b></div>
        ${Q.map((q, k) => `<div class="aio-q3" style="margin:14px 0"><p class="aio-q" style="font-size:1rem">${k + 1}. ${esc(q.q)}</p>
          ${q.o.map((o, j) => `<button class="btn ghost ${submitted ? (j === q.a ? 'ok' : pick[k] === j ? 'bad' : '') : pick[k] === j ? 'ok' : ''}" data-q="${k}" data-j="${j}" ${submitted ? 'disabled' : ''}>${submitted && j === q.a ? '✓ ' : ''}${esc(o)}</button>`).join('')}
          ${submitted ? `<div class="small"><p>${esc(q.why || '')}</p>${q.quote ? `<p class="muted">“${esc(q.quote)}”</p>` : ''}${q.t != null ? `<button class="btn ghost" data-seek="${q.t}">▶ Xem đoạn ${mmss(q.t)}</button>` : ''}</div>` : ''}</div>`).join('')}
        ${submitted ? `<div class="row"><a class="btn" href="#/video/${vid}/dictation">Chép chính tả bài này →</a><button class="btn ghost" data-again>Làm lại</button></div>`
          : `<button class="btn block" data-submit ${n < Q.length ? 'disabled' : ''}>Nộp bài</button>`}`;
      work().querySelectorAll('[data-q]').forEach(b => { b.onclick = () => { pick[b.dataset.q] = +b.dataset.j; draw(false); }; });
      work().querySelector('[data-submit]')?.addEventListener('click', () => {
        addXP(store, 5);
        store.logAttempt({ item: vid, skill: 'L', type: 'V-quiz', correct: Q.every((q, k) => pick[k] === q.a), detail: `${Q.filter((q, k) => pick[k] === q.a).length}/${Q.length}` });
        draw(true);
        if (Q.every((q, k) => pick[k] === q.a)) confetti(60);
      });
      work().querySelectorAll('[data-seek]').forEach(b => { b.onclick = () => { P?.seekTo?.(+b.dataset.seek, true); P?.playVideo?.(); }; });
      work().querySelector('[data-again]')?.addEventListener('click', () => { Object.keys(pick).forEach(k => delete pick[k]); draw(false); });
    };
    draw(false);
  }

  return () => { alive = false; clearInterval(tick); rec?.stop?.(); try { P?.destroy?.(); } catch { /* bỏ qua */ } };
}
