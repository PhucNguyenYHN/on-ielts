import * as store from '../store.js';
import { CONFIG, USERS, switchUser } from '../config.js';
import { forgetPin } from '../lock.js';
import { esc, bi } from '../util.js';
import { audioPrefs, setAudioPrefs, say } from '../tts.js';
import { DAILY_MINUTES, setDailyMinutes } from '../path.js';
import { motionPref, setMotion } from '../motion.js';

// Cài đặt thêm cho hồ sơ học kiểu AIO: trình độ, mục tiêu, phút mỗi ngày, giọng, tốc độ đọc, IPA
const LV = [['A1', 'Mới bắt đầu', 'Chào hỏi, giới thiệu tên, quê, nghề bằng câu rất ngắn.'],
  ['A2', 'Sơ cấp', 'Nói về công việc hằng ngày, hỏi đáp đơn giản, kể việc đã xảy ra.'],
  ['B1', 'Trung cấp', 'Trao đổi chuyên môn quen thuộc, nghe hiểu ý chính bài nói rõ ràng.'],
  ['B2', 'Trung cao cấp', 'Thảo luận ca bệnh, nghe hội thảo, trình bày có lập luận.'],
  ['C1', 'Cao cấp', 'Dùng tiếng Anh linh hoạt trong học thuật và công việc.']];
const GOALS = ['Giao tiếp hằng ngày', 'Giao tiếp với bệnh nhân', 'Nghe hội thảo y khoa', 'Đọc tài liệu chuyên môn', 'Trình bày báo cáo', 'Thi chứng chỉ'];
function aioBlock(s) {
  const p = s.prefs || {}, a = audioPrefs();
  const lv = p.level || 'A2', goals = p.goals || ['Giao tiếp với bệnh nhân', 'Nghe hội thảo y khoa'];
  return `<div class="aio-hub-head"><h1>Cài đặt.</h1><p>Chỉnh trình độ, mục tiêu và cách app đọc mẫu cho hợp với anh.</p></div>
    <div class="card"><h3>Trình độ</h3><p class="muted small">Bài học và câu dịch ngẫu nhiên lọc theo trình độ này. Chưa chắc thì làm bài kiểm tra lên cấp.</p>
      <div class="aio-lvpick">${LV.map(([k, n, d]) => `<button class="${k === lv ? 'on' : ''}" data-lv="${k}"><b>${k}</b><span>${n}</span><small>${d}</small></button>`).join('')}</div>
      <a class="btn ghost" href="#/lvtest">Làm bài kiểm tra lên cấp</a></div>
    <div class="card"><h3>Mục tiêu học</h3><div class="aio-chips" data-goals>${GOALS.map(g => `<button class="btn ghost ${goals.includes(g) ? 'on' : ''}" data-g="${esc(g)}">${goals.includes(g) ? '✓ ' : ''}${esc(g)}</button>`).join('')}</div></div>
    <div class="card"><h3>Thời gian mỗi ngày</h3><div class="row">${[10, 15, 20, 30, 45, 60].map(n => `<button class="btn ${n === DAILY_MINUTES ? '' : 'ghost'}" data-min="${n}">${n} phút</button>`).join('')}</div>
      <p class="muted small">Dùng để tính kế hoạch hôm nay và dự báo số tuần xong lộ trình.</p></div>
    <div class="card"><h3>Chuyển động</h3><div class="row">${[['full', 'Đầy đủ'], ['reduce', 'Giảm']].map(([k, t]) => `<button class="btn ${motionPref() === k ? '' : 'ghost'}" data-mo="${k}">${t}</button>`).join('')}</div>
      <p class="muted small">Giảm: tắt hiệu ứng động, linh vật đứng yên.</p></div>
    <div class="card"><h3>Giọng đọc mẫu</h3>
      <div class="row">${[['en-GB', '🇬🇧 Anh–Anh'], ['en-US', '🇺🇸 Anh–Mỹ']].map(([k, t]) => `<button class="btn ${(p.accent || 'en-GB') === k ? '' : 'ghost'}" data-acc="${k}">${t}</button>`).join('')}</div>
      <p class="eyebrow" style="margin-top:12px">Tốc độ đọc</p>
      <div class="row">${[0.8, 0.9, 1, 1.1, 1.2].map(r => `<button class="btn ${Math.abs((a.speed || 1) - r) < 0.01 ? '' : 'ghost'}" data-sp="${r}">${r}x</button>`).join('')}<button class="btn ghost" data-try>🔊 Nghe thử</button></div>
      <label class="aio-sw small" style="margin-top:10px"><input type="checkbox" data-ipa ${p.ipa !== false ? 'checked' : ''}> Hiện phiên âm IPA trong bài học</label></div>`;
}
function bindAio(view) {
  const re = () => { const box = view.querySelector('[data-aio]'); box.innerHTML = aioBlock(store.get()); bindAio(view); };
  view.querySelectorAll('[data-lv]').forEach(b => { b.onclick = () => { store.update(s => { s.prefs.level = b.dataset.lv; }); re(); }; });
  view.querySelectorAll('[data-g]').forEach(b => { b.onclick = () => { store.update(s => { const g = new Set(s.prefs.goals || ['Giao tiếp với bệnh nhân', 'Nghe hội thảo y khoa']); g.has(b.dataset.g) ? g.delete(b.dataset.g) : g.add(b.dataset.g); s.prefs.goals = [...g]; }); re(); }; });
  view.querySelectorAll('[data-min]').forEach(b => { b.onclick = () => { setDailyMinutes(+b.dataset.min); re(); }; });
  view.querySelectorAll('[data-mo]').forEach(b => { b.onclick = () => { setMotion(b.dataset.mo); re(); }; });
  view.querySelectorAll('[data-acc]').forEach(b => { b.onclick = () => { store.update(s => { s.prefs.accent = b.dataset.acc; }); re(); }; });
  view.querySelectorAll('[data-sp]').forEach(b => { b.onclick = () => { setAudioPrefs({ speed: +b.dataset.sp }); re(); }; });
  view.querySelector('[data-try]').onclick = () => say('Good morning. How are you feeling today?', { lang: store.get().prefs.accent || 'en-GB' });
  view.querySelector('[data-ipa]').onchange = e => store.update(s => { s.prefs.ipa = e.target.checked; });
}

export default function settings(view) {
  const s = store.get();
  view.innerHTML = `${CONFIG.aio ? `<div data-aio>${aioBlock(s)}</div>` : `<h1>${bi('Cài đặt', 'Settings')}</h1>`}
    <div class="card">
      <h3>Người học</h3>
      <p class="meta">Đang học với hồ sơ <b>${esc(CONFIG.learner)}</b>. Mỗi hồ sơ có tiến độ, từ vựng và bài viết riêng.</p>
      <div class="row">${Object.entries(USERS).map(([id, u]) => `<button class="btn ${id === CONFIG.user ? '' : 'ghost'}" data-user="${id}" ${id === CONFIG.user ? 'disabled' : ''}>${esc(u.learner)}</button>`).join('')}</div>
      ${CONFIG.pin ? '<p class="muted small" style="margin-top:8px">🔒 Tài khoản này có mã PIN. Dùng chung máy với người khác thì bấm Khóa trước khi đưa máy.</p><button class="btn ghost" data-lock>🔒 Khóa trên máy này</button>' : ''}
    </div>
    <div class="card" ${CONFIG.aio ? 'hidden' : ''}>
      <h3>Giao diện</h3>
      <div class="seg" data-theme-seg>
        <button data-th="light">☀️ Sáng</button><button data-th="dark">🌙 Tối</button><button data-th="auto">Theo máy</button>
      </div>
      <p class="muted small">Mặc định là Sáng. "Theo máy" tự đổi sáng/tối theo cài đặt của điện thoại.</p>
    </div>
    <div class="card" ${CONFIG.aio ? 'hidden' : ''}>
      <label for="accent"><b>Giọng phát âm mẫu</b></label>
      <select id="accent">
        <option value="en-GB">Anh–Anh</option>
        <option value="en-US">Anh–Mỹ</option>
      </select>
      <p class="muted small">Dùng khi tự đọc từ và câu ví dụ. Thẻ từ vựng luôn có nút nghe cả hai giọng.</p>
    </div>
    <div class="card">
      <h3>Đồng bộ</h3>
      <p class="meta">${store.apiOn() ? 'Đã nối Google Sheets. Tiến độ dùng chung giữa iPhone và máy tính.' : 'Chưa nối máy chủ: tiến độ chỉ lưu trên máy này.'}</p>
      <p class="meta">Lượt làm bài chờ gửi: <b data-pending>${store.pendingCount()}</b></p>
      <div class="row">
        <button class="btn" data-sync ${store.apiOn() ? '' : 'disabled'}>Đồng bộ ngay</button>
        <button class="btn ghost" data-pull ${store.apiOn() ? '' : 'disabled'}>Lấy dữ liệu từ máy chủ</button>
      </div>
      <p class="small muted" data-msg></p>
    </div>
    <div class="card">
      <h3>Khác</h3>
      <p class="meta">Người học: ${esc(CONFIG.learner)}${CONFIG.examDate ? ` · Kỳ thi dự kiến: ${esc(new Date(CONFIG.examDate + 'T00:00:00').toLocaleDateString('vi-VN'))}` : ''}</p>
      <div class="row">
        <a class="btn ghost" href="#/mic">Thử micro</a>
        <button class="btn ghost" data-export>Tải bản sao lưu</button>
        <button class="btn danger" data-reset>Xóa dữ liệu trên máy này</button>
      </div>
    </div>`;
  view.querySelectorAll('[data-user]').forEach(b => { b.onclick = () => { if (confirm(`Chuyển sang hồ sơ ${USERS[b.dataset.user].learner}?`)) switchUser(b.dataset.user); }; });
  view.querySelector('[data-lock]')?.addEventListener('click', () => { forgetPin(); switchUser('thao'); });
  const msg = view.querySelector('[data-msg]');
  if (CONFIG.aio) bindAio(view);
  // Chọn giao diện sáng / tối / theo máy, lưu trên máy này
  const curTheme = () => { try { return localStorage.getItem('ielts.theme') || 'light'; } catch { return 'light'; } };
  const markTheme = () => view.querySelectorAll('[data-th]').forEach(b => b.classList.toggle('on', b.dataset.th === curTheme()));
  view.querySelectorAll('[data-th]').forEach(b => {
    b.onclick = () => {
      try { localStorage.setItem('ielts.theme', b.dataset.th); } catch { /* bỏ qua */ }
      document.documentElement.dataset.theme = b.dataset.th;
      markTheme();
    };
  });
  markTheme();
  const sel = view.querySelector('#accent');
  sel.value = s.prefs.accent;
  sel.onchange = () => store.update(st => { st.prefs.accent = sel.value; });

  view.querySelector('[data-sync]').onclick = async () => {
    msg.textContent = 'Đang đồng bộ…';
    await store.flush();
    await store.pushState();
    view.querySelector('[data-pending]').textContent = store.pendingCount();
    msg.textContent = store.pendingCount() ? 'Còn lượt chưa gửi được, kiểm tra mạng.' : 'Đã đồng bộ xong.';
  };
  view.querySelector('[data-pull]').onclick = async () => {
    if (!confirm('Thay dữ liệu trên máy này bằng bản trên máy chủ?')) return;
    msg.textContent = 'Đang tải…';
    const changed = await store.pullState(true);
    msg.textContent = changed ? 'Đã lấy dữ liệu từ máy chủ.' : 'Máy chủ chưa có dữ liệu hoặc không kết nối được.';
  };
  view.querySelector('[data-export]').onclick = () => {
    const blob = new Blob([JSON.stringify(store.get(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ielts-sao-luu-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  view.querySelector('[data-reset]').onclick = () => {
    if (!confirm('Xóa toàn bộ tiến độ trên máy này? Bản trên máy chủ (nếu có) vẫn giữ.')) return;
    store.resetLocal();
    location.hash = '#/';
    location.reload();
  };
}
