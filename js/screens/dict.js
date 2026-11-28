// Từ điển (kiểu AIO): #/dict (trang tra) và #/dict/<từ> (trang một từ).
// Dữ liệu EN từ dictionaryapi.dev (có CORS, không cần khóa); nghĩa Việt qua store.api translate (không bắt buộc).
import * as store from '../store.js';
import { esc } from '../util.js';
import { say, stop } from '../tts.js';
import { review } from '../srs.js';

const cache = new Map(); // từ -> mảng entries | null (không thấy)
const HIST_MAX = 20, LIST_MAX = 12, LINES_MAX = 30;
const go = w => { location.hash = '#/dict/' + encodeURIComponent(w); };
const norm = s => String(s || '').trim().toLowerCase();

function remember(w) {
  store.update(s => { s.dictHist = [w, ...(s.dictHist || []).filter(x => x !== w)].slice(0, HIST_MAX); });
}

async function fetchWord(w) {
  if (cache.has(w)) return cache.get(w);
  const r = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(w));
  if (r.status === 404) { cache.set(w, null); return null; }
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const d = await r.json();
  const out = Array.isArray(d) && d.length ? d : null;
  cache.set(w, out);
  return out;
}

const chips = list => list.map(w => `<a class="dc-chip" href="#/dict/${encodeURIComponent(w)}">${esc(w)}</a>`).join('');

function bindSearch(root) {
  root.querySelectorAll('[data-f]').forEach(f => f.addEventListener('submit', e => {
    e.preventDefault();
    const w = norm(f.querySelector('[data-q]').value);
    if (w) go(w);
  }));
}

function home(view) {
  const hist = store.get().dictHist || [];
  const mine = Object.keys(store.get().mywords || {});
  view.innerHTML = `<div class="aio"><div class="aio-hub-head"><p class="eyebrow">Tra cứu</p><h1>Từ điển.</h1>
    <p>Gõ một từ tiếng Anh để xem nghĩa, phiên âm UK/US, ví dụ và từ liên quan.</p></div>
    <form class="dc-search" data-f><input class="aio-in" data-q placeholder="Nhập từ cần tra…" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn" type="submit">Tra</button></form>
    <div class="dc-sec">Tra gần đây</div>
    <div class="dc-chips">${hist.length ? chips(hist) : '<span class="muted small">Chưa tra từ nào.</span>'}</div>
    <div class="dc-sec">Từ đã lưu</div>
    <div class="dc-chips">${mine.length ? chips(mine) : '<span class="muted small">Chưa lưu từ nào.</span>'}</div></div>`;
  bindSearch(view);
}

const uniq = list => [...new Set(list.map(norm).filter(Boolean))].slice(0, LIST_MAX);

// Gom dữ liệu từ nhiều entry thành một cấu trúc phẳng
function digest(entries) {
  const meanings = [], syn = [], ant = [], phon = [];
  for (const e of entries) {
    phon.push(...(e.phonetics || []), ...(e.phonetic ? [{ text: e.phonetic }] : []));
    for (const m of e.meanings || []) {
      syn.push(...(m.synonyms || [])); ant.push(...(m.antonyms || []));
      const defs = (m.definitions || []).slice(0, 5);
      defs.forEach(d => { syn.push(...(d.synonyms || [])); ant.push(...(d.antonyms || [])); });
      meanings.push({ pos: m.partOfSpeech || '', defs: defs.map(d => ({ en: d.definition || '', ex: d.example || '' })) });
    }
  }
  const pick = tag => phon.find(p => p.audio && p.audio.includes(tag)) || {};
  const anyText = (phon.find(p => p.text) || {}).text || '';
  const uk = pick('-uk'), us = pick('-us');
  const strip = t => String(t || '').replace(/\//g, '');
  return {
    meanings, syn: uniq(syn), ant: uniq(ant),
    uk: { ipa: strip(uk.text || anyText), audio: uk.audio || '' },
    us: { ipa: strip(us.text || anyText), audio: us.audio || '' },
  };
}

async function page(view, w, ctx) {
  const play = (url, text, lang) => {
    stop(); ctx.audio?.pause();
    if (!url) return say(text, { lang });
    ctx.audio = new Audio(url);
    ctx.audio.play().catch(() => say(text, { lang }));
  };
  view.innerHTML = `<div class="aio"><div class="aio-top"><a class="btn ghost" href="#/dict">← Từ điển</a>
    <div class="aio-title"><span class="muted small">Từ điển</span><b>${esc(w)}</b></div>
    <form class="dc-quick" data-f><input class="aio-in" data-q placeholder="Tra nhanh…" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn ghost" type="submit">Tra</button></form></div>
    <p class="muted dc-empty">Đang tải…</p></div>`;
  bindSearch(view);
  const msg = view.querySelector('.dc-empty');

  let entries;
  try { entries = await fetchWord(w); } catch {
    if (!ctx.dead) msg.textContent = 'Không tải được từ điển. Anh kiểm tra mạng rồi tra lại nhé.';
    return;
  }
  if (ctx.dead) return;
  if (!entries) {
    msg.innerHTML = 'Không tìm thấy từ này.<br><span class="muted small">Anh kiểm tra chính tả rồi tra lại, hoặc thử dạng gốc của từ (ví dụ "run" thay vì "running").</span>';
    return;
  }
  remember(w);
  const D = digest(entries);
  const lines = [w]; // lines[0] là từ; các dòng sau theo thứ tự định nghĩa, ví dụ (tối đa 30)
  const add = t => (t && lines.length < LINES_MAX ? lines.push(t) - 1 : -1);
  for (const m of D.meanings) for (const d of m.defs) { d.kEn = add(d.en); d.kEx = add(d.ex); }

  const slot = i => (i >= 0 ? `<div class="dc-vi" data-k="${i}"></div>` : '');
  const meaningsHtml = D.meanings.map(m => `<div class="dc-meaning"><span class="dc-pos">${esc(m.pos)}</span>
    ${m.defs.map((d, i) => `<div class="dc-def"><span class="dc-n">${i + 1}</span><div>
      <div>${esc(d.en)}</div>${slot(d.kEn)}
      ${d.ex ? `<div class="dc-ex">“${esc(d.ex)}” <button class="say" type="button" data-ex="${esc(d.ex)}" aria-label="Nghe ví dụ">🔊</button></div>${slot(d.kEx)}` : ''}
    </div></div>`).join('')}</div>`).join('');
  const side = (title, list) => (list.length ? `<div class="dc-card"><div class="dc-sec" style="margin-top:0">${title}</div><div class="dc-chips">${chips(list)}</div></div>` : '');
  const pos = [...new Set(D.meanings.map(m => m.pos).filter(Boolean))];
  const ipaRow = (lbl, o) => `<span><b>${lbl}</b>${o.ipa ? `<span>/${esc(o.ipa)}/</span>` : ''}<button class="say" type="button" data-say="${lbl}" aria-label="Nghe giọng ${lbl}">🔊</button></span>`;

  msg.outerHTML = `<div class="dc-cols"><div class="dc-card">
      <h2 class="dc-word">${esc(w)}</h2><div class="dc-vi" data-k="0"></div>
      <div>${pos.map(p => `<span class="dc-pos">${esc(p)}</span>`).join('')}</div>
      <div class="dc-ipa">${ipaRow('UK', D.uk)}${ipaRow('US', D.us)}</div>
      ${meaningsHtml}
      <div class="dc-actions"><button class="btn" type="button" data-save></button></div></div>
    <div>${side('Đồng nghĩa', D.syn)}${D.syn.length && D.ant.length ? '<div class="dc-gap"></div>' : ''}${side('Trái nghĩa', D.ant)}</div></div>`;
  // Họ từ: dictionaryapi.dev không trả dữ liệu họ từ nên không hiện khối này.

  view.querySelectorAll('[data-say]').forEach(b => b.addEventListener('click', () => {
    const uk = b.dataset.say === 'UK';
    play((uk ? D.uk : D.us).audio, w, uk ? 'en-GB' : 'en-US');
  }));
  view.querySelectorAll('[data-ex]').forEach(b => b.addEventListener('click', () => play('', b.dataset.ex, store.get().prefs?.accent || 'en-GB')));

  let vi = [];
  const first = D.meanings[0]?.defs[0] || { en: '', ex: '', kEn: -1 };
  const saveBtn = view.querySelector('[data-save]');
  const paintSave = () => {
    const on = !!store.get().mywords?.[w];
    saveBtn.textContent = on ? '✓ Đã lưu' : '＋ Lưu vào thẻ ôn';
    saveBtn.classList.toggle('ghost', on);
  };
  paintSave();
  saveBtn.addEventListener('click', () => {
    if (store.get().mywords?.[w]) return;
    const vn = vi[first.kEn] || '';
    store.update(s => {
      (s.mywords ||= {})[w] = { w, p: D.meanings[0]?.pos || '', i: D.uk.ipa || D.us.ipa || '', vn, en: first.en, ex: first.ex || '', exvn: '', t: 'Từ điển' };
      (s.srs ||= {})[w] = review(s.srs[w], 0);
    });
    paintSave();
  });

  if (!store.apiOn()) return;
  try {
    const r = await store.api({ action: 'translate', lines });
    if (ctx.dead) return;
    vi = r.vi || [];
    view.querySelectorAll('[data-k]').forEach(el => { el.textContent = vi[+el.dataset.k] || ''; });
  } catch { /* bỏ phần tiếng Việt, trang vẫn dùng được */ }
}

export default async function dict(view, [word]) {
  const ctx = { dead: false, audio: null };
  const w = norm(word);
  if (w) page(view, w, ctx); else home(view);
  return () => { ctx.dead = true; stop(); ctx.audio?.pause(); };
}
