
let ADMIN_PASS = '979770866';
let currentRank = 'B';
let currentTheme = { a: '#4f8ef7', b: '#7b5cf5' };
let chatOpen = false;
let uploadedImgBase64 = '';
let uploadedImgFile = null;
let countdownTimer = null;
let serverConnected = false;
let unsubscribeRealtime = null;
const THEME_STORAGE_KEY = 'portfolio_theme';
let rgbMode = false;
let rgbRafId = null;
let rgbHue = 0;
let rgbSpeed = 0.4;
let rgbSpeedSaveTimer = null;
let refreshDebounceTimer = null;
let adminSession = false;
let fadeObserver = null;

const RANKS = [
  { rank: 'E', color: '#888888' }, { rank: 'D', color: '#4fc3f7' }, { rank: 'C', color: '#66bb6a' },
  { rank: 'B', color: '#4f8ef7' }, { rank: 'A', color: '#ef5350' }, { rank: 'S', color: '#f0c040' },
  { rank: 'SS', color: '#ff6b00' }, { rank: 'SSS', color: '#ff3c5a' }, { rank: 'National', color: '#00d4ff' }
];
const THEME_COLORS = [
  { name: 'Blue', a: '#4f8ef7', b: '#7b5cf5' }, { name: 'Purple', a: '#a855f7', b: '#7c3aed' },
  { name: 'Cyan', a: '#00d4ff', b: '#0891b2' }, { name: 'Red', a: '#ef4444', b: '#dc2626' },
  { name: 'Green', a: '#22c55e', b: '#16a34a' }, { name: 'Gold', a: '#f0c040', b: '#d97706' },
  { name: 'Pink', a: '#ec4899', b: '#db2777' }, { name: 'Orange', a: '#f97316', b: '#ea580c' }
];

let projects = [
  {
    id: 1, name: 'Young Adults Landing Page', date: '16.05.2026',
    desc: "Young Adults o'quv markazi uchun zamonaviy landing page. Responsive dizayn, silliq animatsiyalar va modern UI.",
    tags: ['HTML', 'CSS', 'JavaScript'], folder: 'Websaytlar', img: ''
  }
];
let folders = ['Websaytlar'];
let skills = [
  { name: 'HTML5', level: 85 },
  { name: 'CSS3', level: 80 },
  { name: 'JavaScript', level: 70 },
  { name: 'Responsive UI', level: 75 }
];

function showToast(msg, type = 'ok') {
  let t = document.getElementById('toast');
  if (!t) {
    t = document.createElement('div');
    t.id = 'toast';
    document.body.appendChild(t);
    t = document.getElementById('toast');
  }
  t.className = `toast toast-${type} show`;
  t.textContent = msg;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => t.classList.remove('show'), 2800);
}

function updateSyncUI(online, label) {
  serverConnected = online;
  const el = document.getElementById('syncBadge');
  if (!el) return;
  el.className = 'sync-badge ' + (online ? 'online' : 'offline');
  el.textContent = label || (online ? '● SERVER' : '○ OFFLINE');
  el.title = online ? 'Supabase bilan ulangan' : 'Mahalliy rejim — Admin paneldan URL kiriting';
}

function saveThemeLocal(theme) {
  localStorage.setItem(
    THEME_STORAGE_KEY,
    JSON.stringify({
      a: theme.a,
      b: theme.b,
      mode: rgbMode ? 'rgb' : 'solid',
      rgbSpeed,
      at: Date.now()
    })
  );
}

function rgbSpeedToSlider(step) {
  return Math.min(10, Math.max(1, Math.round(step * 10)));
}

function sliderToRgbSpeed(slider) {
  return Math.min(1, Math.max(0.1, parseInt(slider, 10) / 10));
}

function rgbSpeedLabelText(slider) {
  const n = parseInt(slider, 10);
  if (n <= 2) return 'Sekin';
  if (n <= 4) return "O'rta";
  if (n <= 7) return 'Tez';
  return 'Juda tez';
}

function applyRgbMotionSpeed() {
  const ringSec = Math.max(3, 16 - rgbSpeed * 12);
  const glowSec = Math.max(2.5, ringSec * 0.75);
  document.documentElement.style.setProperty('--rgb-ring-dur', `${ringSec}s`);
  document.documentElement.style.setProperty('--rgb-glow-dur', `${glowSec}s`);
}

function syncRgbSpeedUI() {
  const slider = document.getElementById('rgbSpeedSlider');
  const label = document.getElementById('rgbSpeedLabel');
  const val = rgbSpeedToSlider(rgbSpeed);
  if (slider) slider.value = String(val);
  if (label) label.textContent = rgbSpeedLabelText(val);
  applyRgbMotionSpeed();
}

function onRgbSpeedInput(val) {
  rgbSpeed = sliderToRgbSpeed(val);
  syncRgbSpeedUI();
  saveThemeLocal(currentTheme);
  if (rgbMode) startRgbCycle();
  clearTimeout(rgbSpeedSaveTimer);
  rgbSpeedSaveTimer = setTimeout(() => {
    persistSettings()
      .then(() => showToast('RGB tezligi saqlandi'))
      .catch(() => {});
  }, 500);
}

function loadThemeLocal() {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function initThemeEarly() {
  const local = loadThemeLocal();
  if (local?.rgbSpeed != null) rgbSpeed = Number(local.rgbSpeed) || 0.4;
  applyRgbMotionSpeed();
  if (local?.mode === 'rgb') {
    setRgbMode(true, false);
  } else if (local?.a && local?.b) {
    setTheme({ a: local.a, b: local.b, name: 'Saved' }, false);
  }
}

function hslToHex(h, s, l) {
  s /= 100;
  l /= 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = (x) => Math.round(255 * x).toString(16).padStart(2, '0');
  return `#${to(f(0))}${to(f(8))}${to(f(4))}`;
}

function stopRgbCycle() {
  if (rgbRafId) {
    cancelAnimationFrame(rgbRafId);
    rgbRafId = null;
  }
}

function startRgbCycle() {
  stopRgbCycle();
  const tick = () => {
    rgbHue = (rgbHue + rgbSpeed) % 360;
    const a = hslToHex(rgbHue, 72, 52);
    const b = hslToHex((rgbHue + 55) % 360, 72, 42);
    applyThemeVars({ a, b });
    rgbRafId = requestAnimationFrame(tick);
  };
  rgbRafId = requestAnimationFrame(tick);
}

function updateRgbBtn() {
  const btn = document.getElementById('rgbModeBtn');
  if (!btn) return;
  btn.classList.toggle('active', rgbMode);
  btn.textContent = rgbMode ? '🌈 RGB yoqilgan' : '🌈 RGB rejim (ranglar aylanadi)';
}

function setRgbMode(on, save = true) {
  rgbMode = on;
  updateRgbBtn();
  if (rgbMode) {
    document.documentElement.classList.add('rgb-theme');
    startRgbCycle();
  } else {
    document.documentElement.classList.remove('rgb-theme');
    stopRgbCycle();
    applyThemeVars(currentTheme);
    const rank = RANKS.find((x) => x.rank === currentRank);
    if (rank) setRank(rank, false);
  }
  saveThemeLocal(currentTheme);
  renderColorSwatches();
  if (save) {
    persistSettings()
      .then(() => showToast('RGB rejim saqlandi'))
      .catch(() => showToast('Mahalliy saqlandi', 'err'));
  }
}

function toggleRgbMode() {
  setRgbMode(!rgbMode);
}

function applyCustomTheme() {
  const a = document.getElementById('themePickerA')?.value;
  const b = document.getElementById('themePickerB')?.value;
  if (!a || !b) return;
  if (rgbMode) setRgbMode(false, false);
  setTheme({ a, b, name: 'Custom' });
}

function applyLoadedData(data, options = { applyTheme: true, applyRank: true }) {
  if (!data) return;
  if (data.projects && data.projects.length) projects = data.projects;
  if (data.folders && data.folders.length) folders = [...new Set(data.folders)];
  const s = data.settings;
  if (!s) return;
  if (s.site_title) {
    document.title = s.site_title;
    const inp = document.getElementById('settingSiteTitle');
    if (inp) inp.value = s.site_title;
  }
  if (s.bio) {
    document.getElementById('heroBioText').textContent = s.bio;
    const inp = document.getElementById('settingBio');
    if (inp) inp.value = s.bio;
  }
  if (options.applyRank && s.rank) {
    const r = RANKS.find((x) => x.rank === s.rank);
    if (r) setRank(r, false);
  }
  if (s.skills_json) {
    let sk = s.skills_json;
    if (typeof sk === 'string') {
      try { sk = JSON.parse(sk); } catch { sk = null; }
    }
    if (Array.isArray(sk) && sk.length) {
      skills = sk;
      renderSkills();
      renderAdminSkillsEditor();
    }
  }
  if (s.rgb_speed != null && !Number.isNaN(Number(s.rgb_speed))) {
    rgbSpeed = Number(s.rgb_speed);
    syncRgbSpeedUI();
  }

  if (!options.applyTheme) return;

  const localTheme = loadThemeLocal();
  if (localTheme?.rgbSpeed != null) {
    rgbSpeed = Number(localTheme.rgbSpeed) || rgbSpeed;
    syncRgbSpeedUI();
  }

  if (localTheme?.mode === 'rgb') {
    setRgbMode(true, false);
    return;
  }
  if (localTheme?.a && localTheme?.b) {
    setTheme({ a: localTheme.a, b: localTheme.b, name: 'Saved' }, false);
  } else if (s.theme_mode === 'rgb') {
    setRgbMode(true, false);
  } else if (s.theme_primary && s.theme_secondary) {
    setTheme({ a: s.theme_primary, b: s.theme_secondary, name: 'Server' }, false);
    saveThemeLocal(currentTheme);
  }
}

async function persistSettings() {
  const siteTitle = document.getElementById('settingSiteTitle')?.value || document.title;
  const bio = document.getElementById('settingBio')?.value || '';
  await PortfolioAPI.saveSettings({
    siteTitle,
    bio,
    rank: currentRank,
    themeA: currentTheme.a,
    themeB: currentTheme.b,
    themeMode: rgbMode ? 'rgb' : 'solid',
    rgbSpeed,
    skillsJson: skills
  });
}

function scheduleRefreshFromServer() {
  clearTimeout(refreshDebounceTimer);
  refreshDebounceTimer = setTimeout(refreshFromServer, 900);
}

async function refreshFromServer() {
  if (!PortfolioAPI.isConnected()) return;
  try {
    const data = await PortfolioAPI.loadAll();
    applyLoadedData(data, { applyTheme: false, applyRank: false });
    renderProjects();
    if (document.getElementById('adminPanelModal')?.classList.contains('active')) {
      renderAdminProjectsList();
    }
  } catch (_) { /* ignore */ }
}

async function bootstrapPortfolio() {
  PortfolioAPI.init();
  initThemeEarly();
  createParticles();
  updateSyncUI(false, '● ...');

  const url = PortfolioAPI.getUrl();
  if (!url) {
    const cached = PortfolioAPI.loadLocal();
    if (cached) applyLoadedData(cached);
    updateSyncUI(false, '○ URL');
    renderProjects();
    renderSkills();
    observeFadeIn();
    return;
  }

  try {
    const test = await PortfolioAPI.testConnection();
    if (!test.ok) throw new Error(test.error);
    const data = await PortfolioAPI.loadAll();
    applyLoadedData(data);
    if (unsubscribeRealtime) unsubscribeRealtime();
    unsubscribeRealtime = PortfolioAPI.subscribe(() => scheduleRefreshFromServer());
    updateSyncUI(true);
  } catch (err) {
    const cached = PortfolioAPI.loadLocal();
    if (cached) applyLoadedData(cached);
    updateSyncUI(false, '○ OFFLINE');
    console.warn('Server:', err.message);
  }

  renderProjects();
  renderSkills();
  observeFadeIn();
}

async function saveServerUrl() {
  const input = document.getElementById('settingSupabaseUrl');
  const url = input?.value.trim();
  if (!url) {
    showToast("Supabase URL kiriting", 'err');
    return;
  }
  PortfolioAPI.saveUrl(url);
  updateSyncUI(false, '● ...');
  const test = await PortfolioAPI.testConnection();
  if (!test.ok) {
    updateSyncUI(false, '○ XATO');
    showToast('Ulanish xatosi: ' + test.error, 'err');
    return;
  }
  await refreshFromServer();
  if (unsubscribeRealtime) unsubscribeRealtime();
  unsubscribeRealtime = PortfolioAPI.subscribe(() => scheduleRefreshFromServer());
  updateSyncUI(true);
  showToast('Server muvaffaqiyatli ulandi!');
}

// PARTICLES
function createParticles() {
  const c = document.getElementById('particles');
  if (!c) return;
  c.innerHTML = '';
  const colors = [currentTheme.a, currentTheme.b, '#ffffff40', '#ffffff18'];
  for (let i = 0; i < 28; i++) {
    const p = document.createElement('div');
    p.className = 'particle';
    const s = Math.random() * 3 + 1;
    const col = colors[Math.floor(Math.random() * colors.length)];
    p.style.cssText = `width:${s}px;height:${s}px;left:${Math.random() * 100}%;background:${col};box-shadow:0 0 ${s * 5}px ${col};animation-duration:${Math.random() * 14 + 9}s;animation-delay:${Math.random() * 12}s;`;
    c.appendChild(p);
  }
}

// MODAL
function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('active');
  if (id === 'adminPanelModal') document.body.classList.add('admin-open');
}
function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('active');
  if (id === 'adminPanelModal') {
    adminSession = false;
    document.body.classList.remove('admin-open');
  }
  if (id === 'projectModal' && countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
}
document.querySelectorAll('.modal-overlay').forEach((m) => {
  m.addEventListener('click', (e) => {
    if (e.target === m) {
      m.classList.remove('active');
      if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
    }
  });
});

// ADMIN AUTH
function openAdminAuth() {
  document.getElementById('adminPassInput').value = '';
  document.getElementById('adminAuthError').style.display = 'none';
  openModal('adminAuthModal');
  setTimeout(() => document.getElementById('adminPassInput').focus(), 350);
}
function checkAdminPass() {
  const v = document.getElementById('adminPassInput').value;
  if (v === ADMIN_PASS) {
    closeModal('adminAuthModal');
    openAdminPanel();
  } else {
    const err = document.getElementById('adminAuthError');
    err.textContent = "❌ Noto'g'ri parol!";
    err.style.display = 'block';
    document.getElementById('adminPassInput').value = '';
    document.getElementById('adminPassInput').focus();
    setTimeout(() => { err.style.display = 'none'; }, 3000);
  }
}

// ADMIN PANEL
function openAdminPanel() {
  adminSession = true;
  renderAdminProjectsList();
  renderRankSwatches();
  renderColorSwatches();
  renderAdminSkillsEditor();
  updateRgbBtn();
  syncRgbSpeedUI();
  const pa = document.getElementById('themePickerA');
  const pb = document.getElementById('themePickerB');
  if (pa) pa.value = currentTheme.a;
  if (pb) pb.value = currentTheme.b;
  const urlInp = document.getElementById('settingSupabaseUrl');
  if (urlInp) urlInp.value = PortfolioAPI.getUrl();
  openModal('adminPanelModal');
}

function renderRankSwatches() {
  const c = document.getElementById('rankSwatches');
  c.innerHTML = '';
  RANKS.forEach((r) => {
    const s = document.createElement('div');
    s.className = 'rank-swatch' + (r.rank === currentRank ? ' active-rank' : '');
    s.style.cssText = `color:${r.color};background:${r.color}18;border-color:${r.rank === currentRank ? r.color : r.color + '40'};`;
    s.textContent = r.rank;
    s.title = `Rank ${r.rank}`;
    s.onclick = () => setRank(r);
    c.appendChild(s);
  });
}

function setRank(r, save = true) {
  currentRank = r.rank;
  const accent = currentTheme.a;
  const accentBg = accent + '18';
  const rb = document.getElementById('rankBadge');
  rb.textContent = `RANK ${r.rank}`;
  rb.style.color = accent;
  rb.style.borderColor = accent;
  rb.style.background = accentBg;
  rb.style.boxShadow = `0 0 16px ${accent}40`;
  const hr = document.getElementById('heroRank');
  hr.textContent = `Daraja ${r.rank} · Solid Beginner+`;
  hr.style.color = accent;
  hr.style.borderColor = accent;
  hr.style.background = accentBg;
  hr.style.boxShadow = `0 0 16px ${accent}40`;
  renderRankSwatches();
  if (save) persistSettings().catch(() => showToast('Rank saqlanmadi', 'err'));
}

function renderColorSwatches() {
  const c = document.getElementById('colorSwatches');
  c.innerHTML = '';
  THEME_COLORS.forEach((t) => {
    const s = document.createElement('div');
    const active = t.a === currentTheme.a && t.b === currentTheme.b;
    s.className = 'swatch' + (active ? ' active-swatch' : '');
    s.style.background = `linear-gradient(135deg,${t.a},${t.b})`;
    s.title = t.name;
    s.onclick = () => {
      if (rgbMode) setRgbMode(false, false);
      setTheme(t);
    };
    c.appendChild(s);
  });
  const rgbActive = rgbMode;
  const rgbSw = document.createElement('div');
  rgbSw.className = 'swatch swatch-rgb' + (rgbActive ? ' active-swatch' : '');
  rgbSw.title = 'RGB aylanish';
  rgbSw.onclick = () => toggleRgbMode();
  c.appendChild(rgbSw);
}

function applyThemeVars(t) {
  const root = document.documentElement.style;
  root.setProperty('--accent', t.a);
  root.setProperty('--accent2', t.b);
  root.setProperty('--accent3', t.b);
  root.setProperty('--glow', t.a + '55');
  root.setProperty('--glow2', t.b + '55');
  root.setProperty('--rank-color', t.a);
  root.setProperty('--rank-bg', t.a + '18');
  root.setProperty('--card-border', t.a + '35');
}

function setTheme(t, save = true) {
  currentTheme = { a: t.a, b: t.b };
  applyThemeVars(t);
  saveThemeLocal(currentTheme);
  renderColorSwatches();
  updateParticleColors();
  const rank = RANKS.find((x) => x.rank === currentRank);
  if (rank) setRank(rank, false);
  const pa = document.getElementById('themePickerA');
  const pb = document.getElementById('themePickerB');
  if (pa) pa.value = t.a;
  if (pb) pb.value = t.b;
  if (save) {
    persistSettings()
      .then(() => showToast('Rang saqlandi'))
      .catch(() => showToast('Rang mahalliy saqlandi', 'err'));
  }
}

function updateParticleColors() {
  document.querySelectorAll('.particle').forEach((p, i) => {
    const col = i % 2 === 0 ? currentTheme.a : currentTheme.b;
    p.style.background = col;
    p.style.boxShadow = `0 0 6px ${col}`;
  });
}

function renderAdminProjectsList() {
  const c = document.getElementById('adminProjectsList');
  c.innerHTML = '';
  if (!projects.length) {
    c.innerHTML = '<div style="color:var(--text2);font-family:Share Tech Mono,monospace;font-size:11px;text-align:center;padding:14px">Loyiha yo\'q</div>';
    return;
  }
  projects.forEach((p) => {
    const el = document.createElement('div');
    el.className = 'admin-project-item';
    el.innerHTML = `
      <div class="admin-project-info">
        <strong>${escapeHtml(p.name)}</strong>
        <span>${escapeHtml(p.date)} · ${escapeHtml(p.folder || '')}</span>
      </div>
      <button type="button" class="admin-del-btn" data-id="${p.id}">O'chirish</button>`;
    el.querySelector('.admin-del-btn').addEventListener('click', () => deleteProject(p.id));
    c.appendChild(el);
  });
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function deleteProject(id) {
  if (!confirm("Bu loyihani o'chirishni xohlaysizmi?")) return;
  projects = projects.filter((p) => p.id !== id);
  try {
    await PortfolioAPI.removeProject(id);
    const data = await PortfolioAPI.loadAll().catch(() => null);
    if (data) PortfolioAPI.saveLocal(data);
    showToast('Loyiha o\'chirildi');
  } catch {
    showToast('Serverdan o\'chirilmadi — mahalliy saqlandi', 'err');
  }
  renderAdminProjectsList();
  renderProjects();
}

function changePassword() {
  const cur = document.getElementById('curPass').value;
  const nw = document.getElementById('newPass').value;
  const nw2 = document.getElementById('newPass2').value;
  const err = document.getElementById('passChangeError');
  const suc = document.getElementById('passChangeSuccess');
  err.style.display = 'none';
  suc.style.display = 'none';
  if (cur !== ADMIN_PASS) { err.textContent = "❌ Joriy parol noto'g'ri!"; err.style.display = 'block'; return; }
  if (nw.length < 4) { err.textContent = '❌ Kamida 4 ta belgi!'; err.style.display = 'block'; return; }
  if (nw !== nw2) { err.textContent = '❌ Parollar mos emas!'; err.style.display = 'block'; return; }
  ADMIN_PASS = nw;
  suc.style.display = 'block';
  ['curPass', 'newPass', 'newPass2'].forEach((id) => { document.getElementById(id).value = ''; });
  setTimeout(() => { suc.style.display = 'none'; }, 3000);
}

async function saveSettings() {
  const t = document.getElementById('settingSiteTitle').value;
  const b = document.getElementById('settingBio').value;
  if (t) document.title = t;
  if (b) document.getElementById('heroBioText').textContent = b;
  try {
    await persistSettings();
    showToast('Sozlamalar serverga saqlandi');
  } catch {
    showToast('Mahalliy saqlandi — server ulanmagan', 'err');
  }
  closeModal('adminPanelModal');
}

function previewImg(input) {
  uploadedImgFile = input.files && input.files[0] ? input.files[0] : null;
  if (uploadedImgFile) {
    const reader = new FileReader();
    reader.onload = (e) => {
      uploadedImgBase64 = e.target.result;
      document.getElementById('imgUploadText').innerHTML = `<img src="${e.target.result}" style="max-height:70px;border-radius:6px" alt="">`;
    };
    reader.readAsDataURL(uploadedImgFile);
  }
}

async function addProject() {
  const name = document.getElementById('newProjectName').value.trim();
  const desc = document.getElementById('newProjectDesc').value.trim();
  const date = document.getElementById('newProjectDate').value.trim() || '16.05.2026';
  const folder = document.getElementById('newProjectFolder').value.trim() || 'Websaytlar';
  const tagsStr = document.getElementById('newProjectTags').value;
  const tags = tagsStr.split(',').map((t) => t.trim()).filter(Boolean);
  if (!name) { alert('Loyiha nomini kiriting!'); return; }

  const btn = document.querySelector('[onclick="addProject()"]');
  if (btn) { btn.disabled = true; btn.textContent = '⏳ Yuklanmoqda...'; }

  let img = uploadedImgBase64;
  try {
    if (uploadedImgFile && PortfolioAPI.isConnected()) {
      img = (await PortfolioAPI.uploadImage(uploadedImgFile)) || img;
    }
  } catch {
    showToast('Rasm serverga yuklanmadi — mahalliy saqlandi', 'err');
  }

  const id = Date.now();
  const project = { id, name, desc, date, folder, tags, img };
  projects.unshift(project);
  if (!folders.includes(folder)) folders.push(folder);

  try {
    await PortfolioAPI.upsertProject(project);
    if (PortfolioAPI.isConnected()) await PortfolioAPI.upsertFolder(folder);
    const data = await PortfolioAPI.loadAll().catch(() => null);
    if (data) PortfolioAPI.saveLocal(data);
    showToast('Loyiha qo\'shildi');
  } catch {
    const cached = PortfolioAPI.loadLocal() || {};
    cached.projects = projects;
    cached.folders = folders;
    PortfolioAPI.saveLocal(cached);
    showToast('Mahalliy saqlandi', 'err');
  }

  uploadedImgBase64 = '';
  uploadedImgFile = null;
  ['newProjectName', 'newProjectDesc', 'newProjectFolder', 'newProjectTags'].forEach((i) => {
    document.getElementById(i).value = '';
  });
  document.getElementById('newProjectDate').value = '16.05.2026';
  document.getElementById('newProjectImg').value = '';
  document.getElementById('imgUploadText').innerHTML = '📷 Bosing va rasm tanlang';
  if (btn) { btn.disabled = false; btn.textContent = '+ LOYIHA QO\'SHISH'; }
  renderAdminProjectsList();
  renderProjects();
  updateProjectStats();
}

async function addFolder() {
  const name = document.getElementById('newFolderName').value.trim();
  if (!name) { alert('Papka nomini kiriting!'); return; }
  if (!folders.includes(name)) {
    folders.push(name);
    try {
      await PortfolioAPI.upsertFolder(name);
      showToast(`"${name}" papkasi qo'shildi`);
    } catch {
      showToast('Mahalliy qo\'shildi', 'err');
    }
    renderProjects();
  }
  document.getElementById('newFolderName').value = '';
}

function updateProjectStats() {
  const el = document.getElementById('statProjects');
  if (el) el.textContent = String(projects.length);
  const el2 = document.getElementById('statFolders');
  if (el2) el2.textContent = String(new Set(projects.map((p) => p.folder || 'Websaytlar')).size);
}

// RENDER PROJECTS
function renderProjects() {
  const container = document.getElementById('projectsContainer');
  container.innerHTML = '';
  const grouped = {};
  projects.forEach((p) => {
    const f = p.folder || 'Websaytlar';
    if (!grouped[f]) grouped[f] = [];
    grouped[f].push(p);
  });
  if (!projects.length) {
    container.innerHTML = `<div class="empty-projects fade-in visible"><div class="empty-icon">◈</div><div>// Loyiha yo'q</div><small>Admin panel orqali qo'shing yoki serverdan yuklanishini kuting</small></div>`;
    updateProjectStats();
    return;
  }
  Object.keys(grouped).forEach((fn) => {
    const fg = document.createElement('div');
    fg.className = 'folder-group fade-in';
    fg.innerHTML = `<div class="folder-title">📁 ${fn}</div>`;
    const grid = document.createElement('div');
    grid.className = 'projects-grid';
    grouped[fn].forEach((p) => {
      const card = document.createElement('div');
      card.className = 'project-card';
      const pData = JSON.stringify(p);
      card.innerHTML = `
        <div class="card-rgb"></div>
        <div class="card-preview">
          ${p.img ? `<img src="${p.img}" alt="${p.name}" loading="lazy">` : '<div class="card-preview-placeholder">◈ NO PREVIEW ◈<br><small style="opacity:0.4;font-size:9px">Admin orqali rasm qo\'shing</small></div>'}
        </div>
        <div class="card-body">
          <div class="card-date-row">
            <button class="card-date-arrow" onclick="showCountdown(event,${encodeURIComponent(pData)})">◄</button>
            <span class="card-date">${p.date}</span>
          </div>
          <div class="card-name">${p.name}</div>
          <div class="card-desc">${p.desc || 'Tavsif yo\'q'}</div>
          ${p.tags && p.tags.length ? `<div class="card-tags">${p.tags.map((t) => `<span class="tag">${t}</span>`).join('')}</div>` : ''}
        </div>`;
      card.addEventListener('click', (e) => {
        if (e.target.classList.contains('card-date-arrow')) return;
        showProjectDetail(p);
      });
      grid.appendChild(card);
    });
    fg.appendChild(grid);
    container.appendChild(fg);
  });
  observeFadeIn();
  updateProjectStats();
}

// PROJECT DETAIL
function showProjectDetail(p) {
  const c = document.getElementById('projectModalContent');
  c.innerHTML = `
    ${p.img ? `<img src="${p.img}" class="project-detail-img" alt="${p.name}">` : ''}
    <div class="project-detail-title">${p.name}</div>
    <div class="project-detail-desc">${p.desc || 'Tavsif yo\'q'}</div>
    <div class="project-detail-date">📅 Sana: ${p.date}</div>
    ${p.tags && p.tags.length ? `<div class="card-tags" style="margin-top:14px">${p.tags.map((t) => `<span class="tag">${t}</span>`).join('')}</div>` : ''}
  `;
  openModal('projectModal');
}

// COUNTDOWN
function showCountdown(e, encodedData) {
  e.stopPropagation();
  const p = JSON.parse(decodeURIComponent(encodedData));
  const parts = p.date.split('.');
  const projectDate = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));

  const c = document.getElementById('projectModalContent');
  c.innerHTML = `
    <div class="project-detail-title" style="font-size:13px;margin-bottom:20px">⏱ "${p.name}" — QOYILGANIDAN BU YERGACHA</div>
    <div class="countdown-display" id="liveCountdown">—</div>
    <div class="countdown-label">KUNLAR · SOATLAR · DAQIQALAR · SONIYALAR</div>
    <div style="margin-top:22px;text-align:center;font-family:'Share Tech Mono',monospace;font-size:11px;color:var(--text2)">
      Loyiha sanasi: <span style="color:var(--accent)">${p.date}</span>
    </div>
  `;
  openModal('projectModal');

  function update() {
    const el = document.getElementById('liveCountdown');
    if (!el) return;
    const diff = Date.now() - projectDate.getTime();
    if (diff < 0) { el.textContent = 'KELAJAKDA'; return; }
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    const s = Math.floor((diff % 60000) / 1000);
    el.textContent = `${d}K ${h}S ${m}D ${s}S`;
  }
  update();
  if (countdownTimer) clearInterval(countdownTimer);
  countdownTimer = setInterval(update, 1000);
}

// SKILLS
function renderSkills() {
  const grid = document.getElementById('skillsGrid');
  if (!grid) return;
  grid.innerHTML = skills
    .map(
      (s) => `
    <div class="skill-card">
      <div class="skill-head"><span>${escapeHtml(s.name)}</span><span>${s.level}%</span></div>
      <div class="skill-bar"><div class="skill-fill" data-level="${s.level}"></div></div>
    </div>`
    )
    .join('');
  initSkillsAnimation();
}

function renderAdminSkillsEditor() {
  const box = document.getElementById('adminSkillsEditor');
  if (!box) return;
  box.innerHTML = skills
    .map(
      (s, i) => `
    <div class="admin-skill-row">
      <input type="text" class="form-input" data-skill-name="${i}" value="${escapeHtml(s.name)}" placeholder="Nom">
      <input type="number" class="form-input skill-level-input" data-skill-level="${i}" min="0" max="100" value="${s.level}">
    </div>`
    )
    .join('');
}

async function saveSkillsSettings() {
  const box = document.getElementById('adminSkillsEditor');
  if (!box) return;
  skills = skills.map((s, i) => {
    const name = box.querySelector(`[data-skill-name="${i}"]`)?.value.trim() || s.name;
    const level = Math.min(100, Math.max(0, parseInt(box.querySelector(`[data-skill-level="${i}"]`)?.value, 10) || 0));
    return { name, level };
  });
  renderSkills();
  try {
    await persistSettings();
    showToast("Ko'nikmalar saqlandi");
  } catch {
    showToast('Mahalliy saqlandi', 'err');
  }
}

function initSkillsAnimation() {
  const bars = document.querySelectorAll('#skillsGrid .skill-fill');
  if (!bars.length) return;
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.style.width = e.target.dataset.level + '%';
          io.unobserve(e.target);
        }
      });
    },
    { threshold: 0.2, rootMargin: '0px 0px -40px 0px' }
  );
  bars.forEach((b) => {
    b.style.width = '0';
    io.observe(b);
  });
}

function toggleMobileNav() {
  document.getElementById('navLinks')?.classList.toggle('open');
  document.getElementById('navToggle')?.classList.toggle('active');
}

function closeMobileNav() {
  document.getElementById('navLinks')?.classList.remove('open');
  document.getElementById('navToggle')?.classList.remove('active');
}

// CHAT
function toggleChat() {
  chatOpen = !chatOpen;
  const w = document.getElementById('chat-window');
  if (chatOpen) {
    w.classList.add('open');
    setTimeout(() => document.getElementById('chatInput').focus(), 400);
  } else w.classList.remove('open');
}

async function sendChat() {
  const input = document.getElementById('chatInput');
  const msg = input.value.trim();
  if (!msg) return;
  input.value = '';
  addMsg(msg, 'user');
  showTyping();

  const fallback = getLocalChatReply(msg);
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 800,
        system: `Sen Mamurov Ozodbek ismli frontend dasturchining shaxsiy portfolio saytidagi AI yordamchisisiz.`,
        messages: [{ role: 'user', content: msg }]
      })
    });
    const data = await res.json();
    removeTyping();
    const text = data.content && data.content[0] ? data.content[0].text : fallback;
    addMsg(text, 'bot');
  } catch {
    removeTyping();
    addMsg(fallback, 'bot');
  }
}

function getLocalChatReply(msg) {
  const m = msg.toLowerCase();
  if (m.includes('loyiha') || m.includes('project')) {
    return `Hozirda ${projects.length} ta loyiha mavjud. "Loyihalar" bo'limidan ko'rishingiz mumkin.`;
  }
  if (m.includes('rank') || m.includes('daraja')) {
    return `Ozodbekning hozirgi darajasi: ${currentRank} (Solid Beginner+).`;
  }
  if (m.includes('salom') || m.includes('assalom')) {
    return 'Assalomu alaykum! Men Ozodbek portfolio yordamchisiman. Loyihalar, ko\'nikmalar yoki maqsadlar haqida so\'rashingiz mumkin.';
  }
  return "Men faqat Ozodbek va uning frontend faoliyati haqida yordam bera olaman. Boshqa savol bo'lsa, aniqroq yozing.";
}

function addMsg(text, role) {
  const msgs = document.getElementById('chatMessages');
  const now = new Date();
  const time = now.getHours() + ':' + String(now.getMinutes()).padStart(2, '0');
  const el = document.createElement('div');
  el.className = `msg ${role}`;
  el.innerHTML = `<div class="msg-bubble">${text}</div><div class="msg-time">${time}</div>`;
  msgs.appendChild(el);
  msgs.scrollTop = msgs.scrollHeight;
}

function showTyping() {
  const msgs = document.getElementById('chatMessages');
  const el = document.createElement('div');
  el.id = 'typingIndicator';
  el.className = 'msg bot';
  el.innerHTML = '<div class="typing-indicator"><div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div></div>';
  msgs.appendChild(el);
  msgs.scrollTop = msgs.scrollHeight;
}
function removeTyping() {
  const el = document.getElementById('typingIndicator');
  if (el) el.remove();
}

// FADE IN
function observeFadeIn() {
  if (!fadeObserver) {
    fadeObserver = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) e.target.classList.add('visible'); }),
      { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
    );
  }
  document.querySelectorAll('.fade-in:not(.visible)').forEach((el) => fadeObserver.observe(el));
}

document.addEventListener('DOMContentLoaded', bootstrapPortfolio);

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-overlay.active').forEach((m) => m.classList.remove('active'));
    if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = null; }
    if (chatOpen) toggleChat();
  }
});
