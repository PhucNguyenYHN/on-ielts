// Đọc báo song ngữ: #/reader (danh sách + tạo bài), #/reader/<id> (đọc, bấm câu xem bản dịch, luyện dịch).
// Bài báo có bản quyền nên chỉ lưu trên máy (localStorage), không đưa vào state đồng bộ.
// Mỗi bài: { id, title, url, ts, paras: [[{ en, vi }]], read, seen: [chỉ số câu đã đọc] }
import * as store from '../store.js';
import { esc } from '../util.js';
import { say, stop } from '../tts.js';
import { addXP } from '../xp.js';
import { storeKey } from '../config.js';
import { match } from './trans.js';

const KEY = storeKey('aio.reader');
const MAX_SENT = 120, BATCH = 40;
const ABBR = /\b(?:Mr|Mrs|Ms|Dr|Prof|St|Sr|Jr|vs|etc|No|U\.S|U\.K|e\.g|i\.e)\.$/;

const loadAll = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
const saveAll = list => localStorage.setItem(KEY, JSON.stringify(list));
const pct = a => { const n = a.paras.reduce((t, p) => t + p.length, 0); return n ? Math.round((a.read || 0) / n * 100) : 0; };

// Tách đoạn (theo xuống dòng) rồi tách câu (theo . ! ?), tối đa MAX_SENT câu
export function splitText(text) {
  const paras = [];
  let count = 0;
  for (const block of String(text).split(/\n+/)) {
    const parts = block.replace(/\s+/g, ' ').trim().match(/[^.!?]+(?:[.!?]+["'”’)\]]*|$)\s*/g) || [];
    const sents = [];
    for (const raw of parts) {
      const s = raw.trim();
      if (!s) continue;
      if (sents.length && ABBR.test(sents[sents.length - 1])) sents[sents.length - 1] += ' ' + s;
      else sents.push(s);
    }
    const room = MAX_SENT - count;
    if (room <= 0) break;
    const take = sents.slice(0, room);
    if (take.length) { paras.push(take); count += take.length; }
  }
  return paras;
}

export default async function reader(view, [id]) {
  const lang = () => store.get().prefs?.accent || 'en-GB';
  const head = (back, crumb, title, badge = '') => `<div class="aio-top"><a class="btn ghost" href="${back}">← ${back === '#/reader' ? 'Đọc báo song ngữ' : 'Đọc & dịch'}</a>
    <div class="aio-title"><span class="muted small">${esc(crumb)}</span><b>${esc(title)}</b></div>${badge}</div>`;
  if (id) return openArticle();
  return listPage();

  // ---------- Danh sách và tạo bài ----------
  function listPage() {
    const draw = () => {
      const list = loadAll().sort((a, b) => b.ts - a.ts);
      view.innerHTML = `${head('#/hub/read', 'Đọc & dịch', 'Đọc báo song ngữ')}
        <div class="aio-hub-head"><p class="eyebrow">Ba tầng · tầng 3</p><h1>Đọc báo song ngữ.</h1>
          <p>Dán một bài báo tiếng Anh, app tách từng câu và dịch sang tiếng Việt. Anh bấm câu nào xem nghĩa câu đó, bấm đúp từ lạ để tra, rồi luyện dịch lại cả bài.</p></div>
        <div class="card rd-new">
          <label class="small muted">Dán link bài báo</label>
          <div class="row"><input class="aio-in" data-url placeholder="https://…" spellcheck="false"><button class="btn ghost" data-fetch>Lấy bài</button></div>
          <label class="small muted">Tiêu đề</label>
          <input class="aio-in" data-title placeholder="Tiêu đề bài (tùy chọn)">
          <label class="small muted">Hoặc dán nội dung bài</label>
          <textarea class="aio-tin" data-text rows="7" placeholder="Dán nội dung tiếng Anh vào đây. Tối đa ${MAX_SENT} câu đầu." spellcheck="false"></textarea>
          <div class="row"><button class="btn" data-make>Tạo bài đọc</button><span class="muted small" data-msg></span></div>
        </div>
        <h2 class="rd-h">Bài đã tạo</h2>
        ${list.length ? `<div class="rd-list">${list.map(a => `<a class="card rd-card" href="#/reader/${esc(a.id)}">
          <b>${esc(a.title)}</b><span class="muted small">${a.paras.reduce((t, p) => t + p.length, 0)} câu · đã đọc ${pct(a)}%</span>
          <div class="bar"><i style="width:${pct(a)}%"></i></div></a>`).join('')}</div>` : '<p class="muted">Chưa có bài nào. Dán một bài ở trên để bắt đầu.</p>'}`;
      const $ = s => view.querySelector(s);
      const msg = (t, bad) => { const m = $('[data-msg]'); m.textContent = t; m.className = 'small ' + (bad ? 'bad-t' : 'muted'); };

      $('[data-fetch]').onclick = async () => {
        const url = $('[data-url]').value.trim();
        if (!url) return;
        msg('Đang lấy bài…');
        try {
          const r = await store.api({ action: 'article', url });
          if (!r?.text) throw new Error('rỗng');
          $('[data-text]').value = r.text;
          if (r.title && !$('[data-title]').value.trim()) $('[data-title]').value = r.title;
          msg('Đã lấy bài. Anh xem lại rồi bấm "Tạo bài đọc".');
        } catch { msg('Không lấy được bài, anh dán nội dung vào ô dưới.', true); }
      };

      $('[data-make]').onclick = async () => {
        const text = $('[data-text]').value.trim();
        const paras = splitText(text);
        const total = paras.reduce((t, p) => t + p.length, 0);
        if (!total) { msg('Anh dán nội dung tiếng Anh trước đã.', true); return; }
        const btn = $('[data-make]');
        btn.disabled = true;
        const lines = paras.flat(), vi = [];
        try {
          for (let k = 0; k < lines.length; k += BATCH) {
            msg(`Đang dịch ${Math.min(k, lines.length)}/${lines.length}…`);
            const chunk = lines.slice(k, k + BATCH);
            const r = await store.api({ action: 'translate', lines: chunk });
            if (!Array.isArray(r?.vi) || r.vi.length !== chunk.length) throw new Error('bản dịch không khớp số câu');
            vi.push(...r.vi);
          }
        } catch (e) {
          msg(`Dịch chưa xong: ${e.message || e}. Anh thử lại sau.`, true);
          btn.disabled = false;
          return;
        }
        let n = 0;
        const art = {
          id: 'a' + Date.now().toString(36), ts: Date.now(), read: 0, seen: [],
          title: $('[data-title]').value.trim() || paras[0][0].slice(0, 60),
          url: $('[data-url]').value.trim(),
          paras: paras.map(p => p.map(en => ({ en, vi: String(vi[n++] ?? '') }))),
        };
        saveAll([art, ...loadAll()]);
        location.hash = `#/reader/${art.id}`;
      };
    };
    draw();
    return () => stop();
  }

  // ---------- Đọc một bài ----------
  function openArticle() {
    const list = loadAll();
    const art = list.find(a => a.id === id);
    if (!art) { view.innerHTML = `${head('#/reader', 'Đọc báo song ngữ', 'Không tìm thấy bài')}<p>Bài này không còn trên máy.</p>`; return; }
    const flat = art.paras.flatMap((p, pi) => p.map(s => ({ ...s, pi })));
    const seen = new Set(art.seen || []);
    const shown = new Set();
    let showAll = false, practice = false, pi = 0, solved = false, confirmDel = false, got = 0, tried = 0;

    const markRead = k => {
      if (seen.has(k)) return;
      seen.add(k);
      art.seen = [...seen]; art.read = seen.size;
      saveAll(loadAll().map(a => (a.id === art.id ? art : a)));
    };

    function side() {
      const p = pct(art);
      return `<div class="card"><h2 style="margin:0 0 8px">Tiến độ.</h2>
        <div class="bar"><i style="width:${p}%"></i></div><p class="small muted">Đã đọc ${art.read || 0}/${flat.length} câu (${p}%)</p>
        ${practice ? `<div class="aio-stat"><div><b>${tried}</b>Đã dịch</div><div><b>${got}</b>Đúng</div></div>
          <button class="btn ghost block" data-stop>Thoát luyện dịch</button>`
          : `<button class="btn block" data-practice>Luyện dịch bài này</button>`}
        <label class="rd-sw"><input type="checkbox" data-all ${showAll ? 'checked' : ''}> Hiện tất cả bản dịch</label>
        <div class="rd-del">${confirmDel ? `<p class="small bad-t">Xóa bài này khỏi máy?</p><div class="row"><button class="btn" data-del-yes>Xóa luôn</button><button class="btn ghost" data-del-no>Giữ lại</button></div>`
          : '<button class="btn ghost small" data-del>Xóa bài</button>'}</div></div>`;
    }

    function articleHtml() {
      let k = 0;
      return art.paras.map(p => `<p class="rd-para">${p.map(s => {
        const i = k++, open = showAll || shown.has(i);
        return `<span class="rd-s ${seen.has(i) ? 'seen' : ''} ${open ? 'open' : ''}" data-i="${i}"><span class="rd-en">${esc(s.en)}</span>${open
          ? `<span class="rd-vi"><button class="say" data-say="${i}">🔊</button> ${esc(s.vi)}</span>` : ''} </span>`;
      }).join('')}</p>`).join('');
    }

    function practiceHtml() {
      if (pi >= flat.length) return `<div class="card result-big"><h2>Xong cả bài</h2><p class="meta">Đúng ${got}/${tried} câu.</p><button class="btn" data-stop>Về bài đọc</button></div>`;
      const s = flat[pi];
      return `<div class="aio-src"><span class="muted small">⇄ Câu ${pi + 1}/${flat.length} · dịch sang tiếng Anh</span><p>${esc(s.vi)}</p></div>
        <textarea class="aio-tin" data-in placeholder="Gõ bản dịch tiếng Anh của anh" spellcheck="false"></textarea>
        <div class="aio-tbar"><button class="btn ghost" data-skip>Xem đáp án</button><span class="sp"></span><button class="btn" data-check><kbd>Enter</kbd> Kiểm tra ✓</button></div>
        <div data-fb></div>`;
    }

    function draw() {
      view.innerHTML = `${head('#/reader', 'Đọc báo song ngữ', art.title, `<span class="badge">${pct(art)}%</span>`)}
        <div class="rd-wrap"><div class="card rd-main" data-main>${practice ? practiceHtml() : articleHtml()}</div><div data-side>${side()}</div></div>`;
      wire();
    }

    function refreshSide() { view.querySelector('[data-side]').innerHTML = side(); wireSide(); }

    function wireSide() {
      const $ = s => view.querySelector(s);
      $('[data-practice]')?.addEventListener('click', () => { practice = true; pi = 0; got = tried = 0; solved = false; draw(); });
      $('[data-stop]')?.addEventListener('click', () => { practice = false; stop(); draw(); });
      $('[data-all]')?.addEventListener('change', e => { showAll = e.target.checked; if (showAll) flat.forEach((_, k) => markRead(k)); draw(); });
      $('[data-del]')?.addEventListener('click', () => { confirmDel = true; refreshSide(); });
      $('[data-del-no]')?.addEventListener('click', () => { confirmDel = false; refreshSide(); });
      $('[data-del-yes]')?.addEventListener('click', () => { saveAll(loadAll().filter(a => a.id !== art.id)); location.hash = '#/reader'; });
    }

    function wire() {
      wireSide();
      const main = view.querySelector('[data-main]');
      if (practice) { wirePractice(main); return; }
      main.addEventListener('click', e => {
        const sayBtn = e.target.closest('[data-say]');
        if (sayBtn) { stop(); say(flat[+sayBtn.dataset.say].en, { lang: lang() }); return; }
        const el = e.target.closest('[data-i]');
        if (!el || window.getSelection().toString().trim()) return;
        const k = +el.dataset.i;
        if (shown.has(k)) shown.delete(k); else shown.add(k);
        markRead(k);
        draw();
      });
      main.addEventListener('dblclick', e => {
        const w = window.getSelection().toString().trim().replace(/^[^A-Za-z]+|[^A-Za-z'-]+$/g, '');
        if (w && !/\s/.test(w)) location.hash = `#/dict/${encodeURIComponent(w.toLowerCase())}`;
      });
    }

    function wirePractice(main) {
      const inp = main.querySelector('[data-in]');
      if (!inp) return;
      const fb = main.querySelector('[data-fb]');
      const s = flat[pi];
      const nextBtn = () => {
        const b = main.querySelector('[data-check]');
        b.innerHTML = `<kbd>Enter</kbd> ${pi + 1 < flat.length ? 'Câu tiếp →' : 'Xem kết quả'}`;
        b.focus();
      };
      const next = () => { stop(); pi++; solved = false; draw(); };
      const done = ok => { solved = true; inp.readOnly = true; tried++; if (ok) got++; markRead(pi); refreshSide(); nextBtn(); };
      const ans = `<div class="aio-answer">${esc(s.en)} <button class="say" data-say-ans>🔊</button></div>`;
      const bindSay = () => fb.querySelector('[data-say-ans]')?.addEventListener('click', () => { stop(); say(s.en, { lang: lang() }); });

      function check() {
        const given = inp.value.trim();
        if (!given) return;
        const m = match(given, [s.en]);
        if (m.exact) {
          fb.innerHTML = `<div class="card aio-match"><p class="good-t"><b>Đúng rồi!</b></p>${ans}</div>`;
          store.logAttempt({ item: `reader:${art.id}#${pi}`, skill: 'R', type: 'R-trans', correct: true, detail: '' });
          addXP(store, 2);
          say(s.en, { lang: lang() });
          done(true);
        } else {
          const p = Math.round(m.score * 100);
          fb.innerHTML = `<div class="card aio-match"><p><b>${p >= 80 ? 'Gần đúng' : 'Chưa khớp'}</b> · Khớp ${m.hit}/${m.total} từ</p><div class="bar"><i style="width:${p}%"></i></div>
            <p class="small"><b>Câu gốc:</b></p>${ans}
            <div class="row"><button class="btn" data-ai>Bản dịch của tôi cũng đúng!</button><button class="btn ghost" data-fix>Sửa lại</button></div></div>`;
          fb.querySelector('[data-fix]').onclick = () => { fb.innerHTML = ''; inp.focus(); };
          fb.querySelector('[data-ai]').onclick = () => askAI(given);
          store.logAttempt({ item: `reader:${art.id}#${pi}`, skill: 'R', type: 'R-trans', correct: false, detail: given });
          bindSay();
          markRead(pi); refreshSide();
        }
        if (m.exact) bindSay();
      }

      async function askAI(given) {
        inp.readOnly = true;
        fb.innerHTML = '<div class="card aio-ai"><p class="muted">Đang gửi cho AI chấm…</p></div>';
        let r = null;
        try { r = store.apiOn() ? await store.api({ action: 'aicheck', vi: s.vi, refs: [s.en], given }) : null; } catch { r = null; }
        const entry = { id: r?.id || 'local' + Date.now(), lesson: 'reader', vi: s.vi, given, ts: Date.now(), res: r?.result || null, sent: !!r };
        store.update(st => { st.trq = [entry, ...(st.trq || [])].slice(0, 80); });
        if (r?.result) {
          const x = r.result;
          fb.innerHTML = `<div class="card aio-ai"><p class="${x.correct ? 'good-t' : 'bad-t'}"><b>${x.correct ? 'Đúng' : 'Chưa đúng'}</b> · AI chấm</p>
            <p>${esc(x.explain || '')}</p>${x.fix ? `<p><b>Gợi ý sửa:</b> ${esc(x.fix)}</p>` : ''}${ans}</div>`;
          if (x.correct) addXP(store, 2);
          done(!!x.correct);
        } else {
          fb.innerHTML = `<div class="card aio-ai"><p><b>Đã ghi lại để AI chấm.</b> ${r ? 'Kết quả sẽ có sau khi AI chấm.' : 'Chưa nối được máy chủ; câu được giữ trên máy và gửi lại lần sau.'}</p>${ans}</div>`;
          addXP(store, 1);
          done(false);
        }
        bindSay();
      }

      inp.focus();
      inp.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); solved ? next() : check(); } };
      main.querySelector('[data-check]').onclick = () => (solved ? next() : check());
      main.querySelector('[data-skip]').onclick = () => {
        if (solved) return;
        fb.innerHTML = `<div class="card aio-match"><p class="muted">Đáp án. Đọc to một lần rồi sang câu sau.</p>${ans}</div>`;
        bindSay();
        say(s.en, { lang: lang() });
        done(false);
      };
    }

    draw();
    return () => stop();
  }
}
