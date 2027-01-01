'use strict';
/* Coopy v4 frontend. Vanilla JS, no dependencies. */

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (iso) => { try { return new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return iso || ''; } };
const fmtTime = (iso) => { try { return new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };

const PLATFORMS = ['Instagram', 'TikTok', 'Facebook', 'LinkedIn', 'X (Twitter)', 'Threads', 'Website / Landing Page', 'OOH / Billboard', 'Cetak', 'Google Ads', 'Meta Ads', 'YouTube / Shorts'];
const FORMAT_LABELS = { vo: 'Script VO', seo: 'Blog SEO/GEO', landing: 'Landing Page', ooh: 'OOH/Cetak', sosmed: 'Sosmed Organik', 'google-ads': 'Google Ads', 'meta-ads': 'Meta Ads', email: 'Email', bebas: 'Bebas', semua: 'Semua format' };
const GENERATOR_FORMATS = [
  { key: 'sosmed', title: 'Sosmed Organik', desc: 'Varian TikTok, IG, Threads, LinkedIn sesuai nada platform.' },
  { key: 'meta-ads', title: 'Meta Ads', desc: '3 angle: primary text, headline, deskripsi, CTA.' },
  { key: 'google-ads', title: 'Google Ads', desc: '15 headline maks 30 kar + 4 deskripsi maks 90 kar.' },
  { key: 'vo', title: 'Script Voice Over', desc: 'Hook 3 detik, ritme enak diucap, estimasi durasi.' },
  { key: 'landing', title: 'Landing Page', desc: 'Hero, pain, manfaat, bukti, penawaran, CTA.' },
  { key: 'seo', title: 'Blog SEO / GEO', desc: 'Pembuka answer-first, heading logis, FAQ.' },
  { key: 'ooh', title: 'OOH / Cetak', desc: '10 variasi headline 3–7 kata + 3 rekomendasi.' },
  { key: 'email', title: 'Email Marketing', desc: 'Subject, preheader, satu ide inti, satu CTA.' },
];
const ENGINE_LABELS = {
  opencode: 'OpenCode',
  claude: 'Claude (Anthropic)',
  codex: 'OpenAI (Codex)',
  agy: 'Antigravity',
  openrouter: 'OpenRouter',
  openai: 'OpenAI API',
  anthropic: 'Anthropic API',
  prompt: 'Prompt Only',
  demo: 'Demo',
};
const FALLBACK_NEEDS = {
  'ig-organic': { label: 'Instagram Organic', group: 'Organic (ORG)', format: 'sosmed' },
  'meta-ads': { label: 'Meta Ads', group: 'Paid Ads (ADS)', format: 'meta-ads' },
  'google-ads': { label: 'Google Ads', group: 'Paid Ads (ADS)', format: 'google-ads' },
  'vo-short': { label: 'Script VO Short Video', group: 'Video & VO', format: 'vo' },
  'landing': { label: 'Landing Page', group: 'Website', format: 'landing' },
  'seo-blog': { label: 'Blog SEO/GEO', group: 'Editorial', format: 'seo' },
  'ooh': { label: 'OOH / Billboard', group: 'Collateral & Cetak', format: 'ooh' },
  'custom': { label: 'Custom', group: 'Lainnya', format: 'bebas' },
};
const PAGE_LABELS = {
  dashboard: 'Dashboard', project: 'Project', briefs: 'Briefs', chat: 'AI Chat',
  draft: 'Draft Studio', generator: 'Generator', research: 'Research',
  knowledge: 'Knowledge', methodology: 'Methodology', history: 'History',
};

let S = { projects: [], briefs: [], drafts: [], research: [], slang: [], swipe: [], chats: [], aiRuns: [], settings: {}, defaultModels: {}, needs: FALLBACK_NEEDS };
let health = null;
let MODELS = null;
let currentTab = 'dashboard';
let selectedProjectId = localStorage.getItem('cs_project') || null;
let selectedDraftId = localStorage.getItem('cs_draft') || null;
let selectedChatId = localStorage.getItem('cs_chat') || null;
let activeBriefId = localStorage.getItem('cs_brief') || null;
let selectedGenFormat = 'sosmed';
let editingBriefId = null;
let briefFilter = 'all';

const NEEDS = () => S.needs || FALLBACK_NEEDS;
const needLabel = (k) => (NEEDS()[k] || {}).label || k;
const needGroup = (k) => (NEEDS()[k] || {}).group || 'Lainnya';
const needFormat = (k) => (NEEDS()[k] || {}).format || 'bebas';

/* ---------- API & Utilities ---------- */
async function api(path_, opts = {}) {
  const r = await window.coopyFetch(path_, { headers: { 'Content-Type': 'application/json' }, ...opts });
  const j = await r.json().catch(() => null);
  if (!j) throw new Error(`Respons server tidak valid${r.status ? ' (' + r.status + ')' : ''}`);
  if (r.ok === false || j.ok === false || (j.error && !j.ok)) {
    const err = new Error(j.error || `Server error ${r.status}`);
    err.data = j;
    throw err;
  }
  return j;
}
const post = (p, body) => api(p, { method: 'POST', body: JSON.stringify(body || {}) });
const put = (p, body) => api(p, { method: 'PUT', body: JSON.stringify(body || {}) });
const del = (p) => api(p, { method: 'DELETE' });

let toastTimer;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 3200);
}
function safe(fn, btn) {
  return async (...args) => {
    if (btn && btn.disabled) return;
    if (btn) btn.disabled = true;
    try { return await fn(...args); }
    catch (e) { toast('Gagal: ' + e.message); }
    finally { if (btn) btn.disabled = false; }
  };
}
function safeUrl(u) {
  const t = String(u || '').trim();
  return /^https?:\/\//i.test(t) ? t : '';
}
function downloadFile(name, content, type = 'text/markdown') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; }
  catch {
    const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta);
    ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch {}
    ta.remove(); return ok;
  }
}

const project = () => S.projects.find(p => p.id === selectedProjectId) || null;
const draft = () => S.drafts.find(d => d.id === selectedDraftId) || null;
const chat = () => S.chats.find(c => c.id === selectedChatId) || null;
const projectBriefs = () => S.briefs.filter(b => b.projectId === selectedProjectId);
const activeBrief = () => projectBriefs().find(b => b.id === activeBriefId) || null;
const briefById = (id) => S.briefs.find(b => b.id === id) || null;
const wordCount = (t) => (String(t).match(/\S+/g) || []).length;

function persistSelection() {
  localStorage.setItem('cs_project', selectedProjectId || '');
  localStorage.setItem('cs_draft', selectedDraftId || '');
  localStorage.setItem('cs_chat', selectedChatId || '');
  localStorage.setItem('cs_brief', activeBriefId || '');
}

/* ---------- Theme (Light / Dark) ---------- */
function isDarkTheme() {
  const set = document.documentElement.dataset.theme;
  if (set === 'dark') return true;
  if (set === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}
function syncThemeIcon() {
  const btn = $('theme-btn'); if (!btn) return;
  const dark = isDarkTheme();
  btn.innerHTML = dark
    ? '<svg class="i" viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>'
    : '<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';
  btn.title = dark ? 'Mode gelap aktif (klik ke terang)' : 'Mode terang aktif (klik ke gelap)';
  btn.setAttribute('aria-label', dark ? 'Ganti ke mode terang' : 'Ganti ke mode gelap');
}
function toggleTheme() {
  const next = isDarkTheme() ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('coopy_theme', next);
  syncThemeIcon();
}

/* ---------- Sidebar Collapse & Popovers ---------- */
function syncSidebarCollapseBtn() {
  const btn = $('sidebar-collapse'); if (!btn) return;
  const mini = document.documentElement.classList.contains('sb-mini');
  btn.title = mini ? 'Perbesar sidebar' : 'Kecilkan sidebar';
  btn.setAttribute('aria-label', btn.title);
  btn.setAttribute('aria-expanded', String(!mini));
}
function openMobileSidebar() {
  $('sidebar').classList.add('open');
  $('sidebar-backdrop').classList.remove('hidden');
}
function closeMobileSidebar() {
  $('sidebar').classList.remove('open');
  $('sidebar-backdrop').classList.add('hidden');
}
function closeAllPopovers(except = null) {
  [['project-popover', 'btn-project-switcher'], ['engine-popover', 'status-pill'], ['tour-menu', 'tour-btn']].forEach(([popId, btnId]) => {
    if (popId === except) return;
    const p = $(popId), b = $(btnId);
    if (p) p.classList.add('hidden');
    if (b) b.setAttribute('aria-expanded', 'false');
  });
}

/* ---------- Editor state and autosave ---------- */
const AUTOSAVE_MS = 1200;
let ed = { id: null, projectId: null, updatedAt: null, rev: 0, saved: 0, dead: false };
let saveTimer;
let saveSeq = 0;
let saveChain = Promise.resolve();
let brandDirtyFor = null;
let brandRev = 0;
let briefDirty = false;
let briefRev = 0;
let projectEpoch = 0;
const isDirty = () => !ed.dead && ed.rev > ed.saved;
const timeNow = () => new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

function setSaveState(text) { $('d-save-state').textContent = text; }
function markDirty() {
  ed.rev++;
  setSaveState('Belum disimpan');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => flushDraft().catch(e => toast('Gagal menyimpan draft: ' + e.message)), AUTOSAVE_MS);
}
function flushDraft(pushVersion = null) {
  clearTimeout(saveTimer);
  const target = ed;
  const rev = target.rev;
  const body = { title: $('d-title').value, format: $('d-format').value, briefId: $('d-brief').value || null, content: $('d-content').value };
  const run = saveChain.then(async () => {
    if (target.dead) return;
    if (!target.id && !body.title.trim() && !body.content.trim()) { target.saved = Math.max(target.saved, rev); if (target === ed) setSaveState(''); return; }
    if (!pushVersion && target.id && target.saved >= rev) return;
    if (target === ed) setSaveState('Menyimpan…');
    try {
      let res = null;
      if (!target.id) {
        if (!target.projectId) throw new Error('Belum ada proyek untuk menyimpan draft.');
        res = await post('/api/drafts', { ...body, projectId: target.projectId, title: body.title || `Draft ${fmtDate(new Date().toISOString())}` });
        target.id = res.draft.id;
        if (target === ed) { selectedDraftId = target.id; persistSelection(); $('d-title').value = $('d-title').value || res.draft.title; }
      }
      if (!res || pushVersion) {
        const data = { ...body };
        if (!data.title) delete data.title;
        if (pushVersion) data.pushVersion = pushVersion;
        res = await put('/api/drafts/' + target.id, data);
      }
      saveSeq++;
      target.saved = Math.max(target.saved, rev);
      if (res && res.draft) {
        target.updatedAt = res.draft.updatedAt;
        const i = S.drafts.findIndex(x => x.id === res.draft.id);
        if (i >= 0) S.drafts[i] = res.draft; else S.drafts.push(res.draft);
      }
      if (target === ed) {
        setSaveState(isDirty() ? 'Belum disimpan' : 'Tersimpan · ' + timeNow());
        renderDraftList(); renderDashboard(); renderVersions();
      }
    } catch (e) {
      if (target === ed) setSaveState('Gagal simpan');
      throw e;
    }
  });
  saveChain = run.catch(() => {});
  return run;
}
async function leaveDraft() {
  for (let i = 0; i < 3 && isDirty(); i++) {
    try { await flushDraft(); }
    catch (e) {
      if (!confirm(`Draft belum tersimpan (${e.message}). Tetap pindah?`)) return false;
      ed.saved = ed.rev;
    }
  }
  return true;
}

/* ---------- Load State & Health ---------- */
async function loadState() {
  let next, seq, tries = 0;
  do { seq = saveSeq; next = await api('/api/state'); } while (seq !== saveSeq && ++tries < 3);
  S = next;
  if (!S.needs) S.needs = FALLBACK_NEEDS;
  if (!project()) selectedProjectId = (S.projects[0] || {}).id || null;
  if (!activeBrief()) {
    const firstActive = projectBriefs().find(b => b.status === 'active') || projectBriefs()[0];
    activeBriefId = firstActive ? firstActive.id : null;
  }
  if (ed.id && S.drafts.some(x => x.id === ed.id && x.projectId === selectedProjectId)) selectedDraftId = ed.id;
  if (!draft() || draft().projectId !== selectedProjectId) {
    const first = S.drafts.find(x => x.projectId === selectedProjectId);
    selectedDraftId = first ? first.id : null;
  }
  if (!chat() || chat().projectId !== selectedProjectId) {
    const mine = S.chats.filter(c => c.projectId === selectedProjectId).slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
    selectedChatId = mine.length ? mine[0].id : null;
  }
  persistSelection();
  renderProjects(); fillBrandContext(); renderNeedsOptions(); renderBriefs(); populateBriefSelects();
  renderResearch(); renderDraftList(); renderKnowledge(); renderHistory(); renderChatList(); renderChatMessages(); renderDashboard(); renderVersions();
  const d = draft();
  if (!isDirty() && (ed.id !== selectedDraftId || (d && String(d.updatedAt) > String(ed.updatedAt)) || (!d && ed.projectId !== selectedProjectId))) loadDraftIntoEditor();
  updateStatusPill(); populateModelSelect($('engine-select').value, true);
}

function engineReady(engine) {
  if (!health) return null;
  if (engine === 'prompt') return true;
  if (engine === 'agy') return !!(health.engines?.agy?.found && health.engines?.agy?.enabled);
  if (['opencode', 'claude', 'codex'].includes(engine)) return !!health.engines?.[engine]?.found;
  if (engine === 'openrouter') return !!health.api?.hasOpenRouter;
  if (engine === 'openai') return !!(health.api?.hasOpenAI || health.engines?.codex?.found);
  if (engine === 'anthropic') return !!(health.api?.hasAnthropic || health.engines?.claude?.found);
  return null;
}

function syncEngineDropdownOptions() {
  const sel = $('engine-select');
  const prev = sel.value;
  const hasOAI = !!health?.api?.hasOpenAI;
  const hasAnt = !!health?.api?.hasAnthropic;
  const hasAgy = !!(health?.engines?.agy?.found && health?.engines?.agy?.enabled);

  const opts = [
    ['opencode', 'OpenCode (Auto)'],
    ['claude', 'Claude · Anthropic'],
    ['codex', 'OpenAI · Codex'],
    ['openrouter', 'OpenRouter API'],
  ];
  if (hasOAI) opts.push(['openai', 'OpenAI API (Direct)']);
  if (hasAnt) opts.push(['anthropic', 'Anthropic API (Direct)']);
  if (hasAgy) opts.push(['agy', 'Antigravity']);
  opts.push(['prompt', 'Prompt Only']);

  sel.innerHTML = opts.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
  const saved = localStorage.getItem('coopy_engine');
  const want = opts.some(([v]) => v === prev) ? prev : (opts.some(([v]) => v === saved) ? saved : '');
  if (want && engineReady(want) !== false) {
    sel.value = want;
  } else {
    const firstOk = opts.find(([v]) => v !== 'prompt' && engineReady(v) === true);
    sel.value = firstOk ? firstOk[0] : (want || 'prompt');
  }
}

async function loadHealth() {
  try { health = await api('/api/health'); } catch { health = null; }
  syncEngineDropdownOptions();
  renderEngineStatus();
  updateStatusPill();
}

function updateStatusPill() {
  const engine = $('engine-select').value;
  const pill = $('status-pill');
  const lbl = $('status-label');
  const ready = engineReady(engine);
  if (engine === 'prompt') {
    pill.className = 'status-dot-btn prompt';
    lbl.textContent = 'Prompt';
    return;
  }
  if (ready === null) {
    pill.className = 'status-dot-btn checking';
    lbl.textContent = 'Cek…';
    return;
  }
  pill.className = 'status-dot-btn ' + (ready ? 'online' : 'offline');
  lbl.textContent = ready ? 'Online' : 'Offline';
}

function renderEngineStatus() {
  const el = $('engine-status');
  if (!health) { el.innerHTML = '<div class="muted small">Server tidak merespons.</div>'; return; }
  const e = health.engines || {};
  const api_ = health.api || {};
  const row = (name, state, detail) =>
    `<div class="eng-row"><span class="eng-left"><span class="eng-dot ${state}"></span><span class="eng-name">${esc(name)}</span></span><span class="eng-detail" title="${esc(detail)}">${esc(detail)}</span></div>`;

  const rows = [
    row('OpenCode', e.opencode?.found ? 'ok' : 'no', e.opencode?.found ? 'Auto router aktif' : 'Tidak terpasang'),
    row('Claude (Anthropic)', e.claude?.found ? 'ok' : (api_.hasAnthropic ? 'ok' : 'no'), e.claude?.found ? 'Login Claude Code' : (api_.hasAnthropic ? 'Anthropic API' : 'Belum tersedia')),
    row('OpenAI (Codex)', e.codex?.found ? 'ok' : (api_.hasOpenAI ? 'ok' : 'no'), e.codex?.found ? 'Login Codex / ChatGPT' : (api_.hasOpenAI ? 'OpenAI API' : 'Belum tersedia')),
    row('OpenRouter API', api_.hasOpenRouter ? 'ok' : 'off', api_.hasOpenRouter ? 'API key aktif' : 'Opsional'),
  ];
  if (e.agy?.found) {
    rows.push(row('Antigravity', e.agy.enabled ? 'ok' : 'off', e.agy.enabled ? 'Aktif' : 'Nonaktif (keamanan)'));
  }
  el.innerHTML = rows.join('');
}

/* ---------- Models Dropdown ---------- */
async function loadModels() {
  if (MODELS) return MODELS;
  try { MODELS = (await api('/api/models')).models || {}; }
  catch { MODELS = {}; }
  return MODELS;
}
function populateModelSelect(engine, keepChoice = false) {
  const sel = $('model-select');
  const prev = keepChoice ? sel.value : (localStorage.getItem('coopy_model_' + engine) || '');
  sel.innerHTML = '<option value="">Default</option>';
  const list = (MODELS && MODELS[engine]) || [];
  const savedDefault = (S.settings.models || {})[engine] || (S.defaultModels || {})[engine] || '';
  const all = [...list];
  if (savedDefault && !all.includes(savedDefault)) all.unshift(savedDefault);
  all.forEach(m => {
    const o = document.createElement('option'); o.value = m; o.textContent = m; sel.appendChild(o);
  });
  if (prev && all.includes(prev)) sel.value = prev;
}
async function refreshModelOptions(engine) {
  populateModelSelect(engine);
  await loadModels();
  populateModelSelect(engine);
}

/* ---------- Projects ---------- */
function renderProjects() {
  const el = $('project-list');
  el.innerHTML = S.projects.length ? '' : '<div class="muted small" style="padding:8px">Belum ada proyek.</div>';
  S.projects.forEach(p => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'project-item' + (p.id === selectedProjectId ? ' active' : '');
    const isDemo = String(p.name || '').startsWith('DEMO');
    const displayName = String(p.name || '').replace(/^DEMO\s*·\s*/, '');
    b.innerHTML = `<div class="pname">${isDemo ? '<span class="demo-badge">DEMO</span>' : ''}${esc(displayName)}</div><div class="pclient">${esc(p.client || p.niche || 'Tanpa klien')}</div>`;
    b.onclick = () => { closeAllPopovers(); selectProject(p.id); };
    el.appendChild(b);
  });
  const p = project();
  const shortName = p ? String(p.name || '').replace(/^DEMO\s*·\s*/, '') : 'Pilih proyek';
  $('sb-proj-name').textContent = shortName;
  $('sb-proj-sub').textContent = p ? (p.client || p.niche || 'Proyek aktif') : 'Belum ada proyek';
  $('project-title').textContent = p ? p.name : 'Belum ada proyek';
  if ($('dash-proj-title')) $('dash-proj-title').textContent = p ? p.name : 'Dashboard';
  $('project-meta').textContent = p ? [p.client, p.niche, (p.platforms || []).slice(0, 4).join(' · ')].filter(Boolean).join('  ·  ') : 'Buat proyek pertama lewat switcher di sidebar.';
}
function resetProjectPanels() {
  projectEpoch++;
  ['ai-output-draft', 'ai-output-generator', 'research-ai-output'].forEach(i => { $(i).innerHTML = ''; $(i).classList.add('hidden'); });
  $('trend-result').innerHTML = '';
  ['fetch-result', 'brief-saved', 'chat-state'].forEach(i => { $(i).textContent = ''; });
  $('gen-brief-select').dataset.key = '';
}
async function confirmLeaveProject() {
  if (!await leaveDraft()) return false;
  if ((brandDirtyFor || briefDirty) && !confirm('Perubahan di form Project atau Brief belum disimpan. Buang perubahan?')) return false;
  brandDirtyFor = null;
  resetBriefForm(true);
  $('b-need').value = 'ig-organic';
  return true;
}
async function selectProject(id) {
  if (id === selectedProjectId) return true;
  if (!await confirmLeaveProject()) return false;
  selectedProjectId = id;
  const first = S.drafts.find(x => x.projectId === id);
  selectedDraftId = first ? first.id : null;
  const mine = S.chats.filter(x => x.projectId === id).slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  selectedChatId = mine.length ? mine[0].id : null;
  if (!activeBrief()) {
    const f = projectBriefs().find(x => x.status === 'active') || projectBriefs()[0];
    activeBriefId = f ? f.id : null;
  }
  persistSelection();
  resetProjectPanels(); loadDraftIntoEditor();
  renderProjects(); fillBrandContext(); renderBriefs(); populateBriefSelects(); renderResearch(); renderDraftList(); renderKnowledge(); renderChatList(); renderChatMessages(); renderDashboard();
  return true;
}
function fillBrandContext() {
  const p = project();
  if (p && brandDirtyFor === p.id) return;
  const v = p || {};
  $('f-name').value = v.name || ''; $('f-client').value = v.client || ''; $('f-niche').value = v.niche || '';
  $('f-language').value = v.language || 'id';
  $('f-audience').value = v.audience || ''; $('f-facts').value = v.productFacts || '';
  $('f-voice').value = v.brandVoice || ''; $('f-avoid').value = v.avoidWords || '';
  $('f-platforms').innerHTML = PLATFORMS.map(pl =>
    `<label><input type="checkbox" value="${esc(pl)}" ${(v.platforms || []).includes(pl) ? 'checked' : ''}>${esc(pl)}</label>`).join('');
  $('trend-keyword').placeholder = v.niche ? `mis. ${v.niche}` : 'Kata kunci niche (kosong = tren umum ID)';
}
async function saveBrandContext() {
  const p = project(); if (!p) return toast('Pilih proyek dulu.');
  const rev = brandRev;
  const platforms = [...document.querySelectorAll('#f-platforms input:checked')].map(i => i.value);
  await put('/api/projects/' + p.id, {
    name: $('f-name').value, client: $('f-client').value, niche: $('f-niche').value, language: $('f-language').value,
    platforms, audience: $('f-audience').value, productFacts: $('f-facts').value,
    brandVoice: $('f-voice').value, avoidWords: $('f-avoid').value,
  });
  if (rev === brandRev) brandDirtyFor = null;
  $('brief-saved').textContent = 'Tersimpan · ' + timeNow();
  await loadState(); updateCountersAndLinter(); toast('Project knowledge tersimpan.');
}

/* ---------- Briefs ---------- */
function renderNeedsOptions() {
  const sel = $('b-need');
  const prev = sel.value;
  sel.innerHTML = '';
  const groups = {};
  Object.entries(NEEDS()).forEach(([key, n]) => { (groups[n.group] = groups[n.group] || []).push([key, n.label]); });
  for (const [group, items] of Object.entries(groups)) {
    const og = document.createElement('optgroup'); og.label = group;
    items.forEach(([key, label]) => { const o = document.createElement('option'); o.value = key; o.textContent = label; og.appendChild(o); });
    sel.appendChild(og);
  }
  if (prev && NEEDS()[prev]) sel.value = prev;
  else if (!sel.value) sel.value = 'ig-organic';
}
function openBriefForm(b = null) {
  const wrap = $('brief-form-wrap');
  wrap.classList.remove('hidden');
  if (b) {
    editingBriefId = b.id;
    fillBriefForm(b);
    briefDirty = false;
    $('brief-form-heading').textContent = 'Edit brief';
    $('btn-save-need-brief').textContent = 'Simpan perubahan';
    $('brief-form-note').textContent = b.title;
  } else {
    resetBriefForm(false);
    $('brief-form-heading').textContent = 'Buat brief baru';
  }
  wrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  $('b-title').focus();
}
function briefCard(b) {
  const div = document.createElement('div');
  const isActive = b.id === activeBriefId;
  div.className = 'item' + (isActive ? ' is-active' : '');
  const statusTag = b.status === 'active' ? 'ok' : b.status === 'final' ? 'brand' : '';
  const lines = [];
  if (b.goal) lines.push(`Goal: ${b.goal}`);
  if (b.angle) lines.push(`Angle: ${b.angle}`);
  if (b.cta) lines.push(`CTA: ${b.cta}`);
  div.innerHTML = `<div class="item-head">
      <div class="tags">
        <span class="tag">${esc(needLabel(b.need))}</span>
        ${b.channel ? `<span class="tag">${esc(b.channel)}</span>` : ''}
        <span class="tag ${statusTag}">${esc(b.status || 'active')}</span>
        ${isActive ? '<span class="tag brand">Aktif di AI</span>' : ''}
      </div>
      <span class="item-meta">${fmtDate(b.updatedAt)}</span>
    </div>
    <div class="item-title">${esc(b.title)}</div>
    ${lines.length ? `<div class="item-body">${esc(lines.join('\n'))}</div>` : ''}
    <div class="item-actions">
      <button class="btn xs ${isActive ? '' : 'primary'}" data-action="set-active-brief" data-id="${esc(b.id)}" ${isActive ? 'disabled' : ''}>${isActive ? 'Brief aktif' : 'Jadikan aktif'}</button>
      <button class="btn xs" data-action="edit-brief" data-id="${esc(b.id)}">Edit</button>
      <button class="btn xs" data-action="brief-to-generator" data-id="${esc(b.id)}">Generator</button>
      <button class="btn xs danger-ghost" data-action="del-brief" data-id="${esc(b.id)}">Hapus</button>
    </div>`;
  return div;
}
function renderBriefs() {
  const el = $('brief-list');
  const all = projectBriefs();
  const items = briefFilter === 'all' ? all : all.filter(b => (b.status || 'active') === briefFilter);
  el.innerHTML = '';
  if (!items.length) {
    el.innerHTML = `<div class="card muted">${all.length ? 'Tidak ada brief pada filter ini.' : 'Belum ada brief. Klik "+ Brief baru" untuk mulai.'}</div>`;
    return;
  }
  const order = [];
  items.forEach(b => { const g = needGroup(b.need); if (!order.includes(g)) order.push(g); });
  order.forEach(g => {
    const sec = document.createElement('div');
    const h = document.createElement('div'); h.className = 'group-title'; h.textContent = g; sec.appendChild(h);
    const grid = document.createElement('div'); grid.className = 'brief-group-grid';
    items.filter(b => needGroup(b.need) === g).forEach(b => grid.appendChild(briefCard(b)));
    sec.appendChild(grid);
    el.appendChild(sec);
  });
}
function populateBriefSelects() {
  const briefs = projectBriefs();
  const fill = (sel, emptyLabel, selected, key) => {
    if (!sel) return;
    const keep = sel.dataset.key === key;
    const prev = sel.value;
    sel.innerHTML = '';
    const o0 = document.createElement('option'); o0.value = ''; o0.textContent = emptyLabel; sel.appendChild(o0);
    briefs.forEach(b => { const o = document.createElement('option'); o.value = b.id; o.textContent = b.title; sel.appendChild(o); });
    const want = keep ? prev : selected;
    sel.value = want && briefs.some(b => b.id === want) ? want : '';
    sel.dataset.key = key;
  };
  const c = chat();
  fill($('chat-brief-select'), 'Project only', c ? c.briefId : activeBriefId, `${selectedProjectId}:${c ? c.id : ''}`);
  fill($('gen-brief-select'), 'Project only', activeBriefId, `${selectedProjectId}`);
  const d = S.drafts.find(x => x.id === ed.id);
  fill($('d-brief'), 'Tanpa brief spesifik', d ? d.briefId : '', `${selectedProjectId}:${ed.id || ''}`);
}
function collectBriefForm() {
  return {
    projectId: selectedProjectId, need: $('b-need').value, channel: $('b-channel').value,
    title: $('b-title').value, goal: $('b-goal').value, audienceSegment: $('b-audience').value,
    angle: $('b-angle').value, mustInclude: $('b-must').value, avoid: $('b-avoid').value,
    cta: $('b-cta').value, period: $('b-period').value, deadline: $('b-deadline').value, status: $('b-status').value,
  };
}
function fillBriefForm(b) {
  $('b-need').value = b.need; $('b-channel').value = b.channel || ''; $('b-title').value = b.title || '';
  $('b-goal').value = b.goal || ''; $('b-audience').value = b.audienceSegment || ''; $('b-angle').value = b.angle || '';
  $('b-must').value = b.mustInclude || ''; $('b-avoid').value = b.avoid || ''; $('b-cta').value = b.cta || '';
  $('b-period').value = b.period || ''; $('b-deadline').value = b.deadline || ''; $('b-status').value = b.status || 'active';
}
function resetBriefForm(hide = true) {
  editingBriefId = null;
  briefDirty = false;
  ['b-channel', 'b-title', 'b-goal', 'b-audience', 'b-angle', 'b-must', 'b-avoid', 'b-cta', 'b-period', 'b-deadline'].forEach(i => { $(i).value = ''; });
  $('b-status').value = 'active';
  $('btn-save-need-brief').textContent = 'Simpan brief';
  $('brief-form-note').textContent = '';
  if (hide) $('brief-form-wrap').classList.add('hidden');
}
async function saveBriefForm(e) {
  e.preventDefault();
  if (!project()) return toast('Pilih proyek dulu.');
  const data = collectBriefForm();
  if (!data.title.trim()) { toast('Judul brief wajib diisi.'); return; }
  const rev = briefRev, epoch = projectEpoch, id = editingBriefId;
  const btn = $('btn-save-need-brief');
  await safe(async () => {
    let createdId = null;
    if (id) await put('/api/briefs/' + id, data);
    else createdId = (await post('/api/briefs', data)).brief.id;
    const same = epoch === projectEpoch;
    if (same && createdId && data.status === 'active') { activeBriefId = createdId; $('gen-brief-select').dataset.key = ''; }
    if (same && rev === briefRev && editingBriefId === id) resetBriefForm(true);
    else if (same && createdId && !editingBriefId) editingBriefId = createdId;
    toast(id ? 'Brief diperbarui.' : 'Brief baru tersimpan.');
    persistSelection();
    await loadState();
  }, btn)();
}
function autoTitle() {
  const need = NEEDS()[$('b-need').value] || {};
  const group = need.group || '';
  let prefix = 'BRIEF';
  if (group.startsWith('Organic')) prefix = 'BRIEF ORG';
  else if (group.startsWith('Paid')) prefix = 'BRIEF ADS';
  else if (group.startsWith('Video')) prefix = 'VIDEO VO';
  else if (group.startsWith('Collateral')) prefix = 'FLYER';
  const channelWord = ($('b-channel').value || need.label || '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/)[0] || 'COPY';
  let monthName = '';
  const per = $('b-period').value;
  if (per) {
    const parts = per.split('-').map(Number);
    if (parts[0] && parts[1]) monthName = new Date(parts[0], parts[1] - 1, 1).toLocaleString('en-US', { month: 'long' }).toUpperCase();
  }
  if (!monthName) {
    const d = new Date();
    if (prefix.includes('ORG')) d.setMonth(d.getMonth() + 1);
    monthName = d.toLocaleString('en-US', { month: 'long' }).toUpperCase();
  }
  const p = project();
  const code = ((p && (p.client || p.name)) || 'PROYEK').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').trim().split(/\s+/)[0] || 'PROYEK';
  $('b-title').value = `${prefix} ${channelWord} ${monthName} ${code}`.replace(/\s+/g, ' ').trim();
}

/* ---------- AI Calls ---------- */
async function callAI({ task, format, briefId, instruction, inputText }) {
  const engine = $('engine-select').value;
  const model = $('model-select').value || '';
  const projectId = selectedProjectId;
  const args = { projectId, briefId: briefId || null, task, format, instruction, inputText };
  if (engine === 'prompt') {
    const r = await post('/api/ai/prompt', args);
    return { engine, model, output: '', prompt: r.prompt, promptOnly: true };
  }
  try {
    const r = await post('/api/ai/run', { engine, model, ...args });
    return { engine, model, output: r.output || '', prompt: r.prompt, ms: r.ms, usedModel: r.model };
  } catch (e) {
    let prompt = e.data && e.data.prompt;
    if (!prompt) prompt = await post('/api/ai/prompt', args).then(r => r.prompt).catch(() => '');
    return { engine, model, output: '', error: e.message, prompt: prompt || '' };
  }
}
function showAIOutput(container, result, origin, { format = 'bebas', briefId = null, canApplyToEditor = false } = {}) {
  container.classList.remove('hidden');
  container.innerHTML = '';
  const head = document.createElement('div'); head.className = 'ai-head';
  const title = document.createElement('b');
  const secs = result.ms ? ` · ${(result.ms / 1000).toFixed(1)}s` : '';
  title.textContent = result.promptOnly ? 'Prompt siap salin' : result.error ? 'AI gagal' : `${ENGINE_LABELS[result.engine] || result.engine}${result.usedModel ? ' · ' + result.usedModel : ''}${secs}`;
  head.appendChild(title);
  const actions = document.createElement('div'); actions.className = 'head-actions';
  const mkBtn = (label, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn xs ' + (cls || ''); b.textContent = label; b.onclick = safe(fn, b); actions.appendChild(b); return b; };
  const textToCopy = result.error || result.promptOnly ? (result.prompt || '') : result.output;
  if (textToCopy) mkBtn(result.error || result.promptOnly ? 'Salin prompt' : 'Salin', '', async () => { toast(await copyText(textToCopy) ? 'Tersalin.' : 'Gagal menyalin.'); });
  if (!result.error && !result.promptOnly && result.output) {
    if (canApplyToEditor) mkBtn('Terapkan ke editor', 'primary', async () => {
      const sameDraft = origin.ed === ed || (origin.ed.id && origin.ed.id === ed.id);
      if (origin.projectId !== selectedProjectId || !sameDraft) return toast('Hasil ini milik draft lain. Buka draft asalnya dulu.');
      if (await applyText(result.output, 'Sebelum menerapkan hasil AI', 'pre-ai-apply')) toast('Diterapkan. Versi lama tersimpan otomatis.');
    });
    mkBtn('Simpan jadi draft', canApplyToEditor ? '' : 'primary', async () => {
      if (!origin.projectId || origin.projectId !== selectedProjectId) return toast('Hasil ini milik proyek lain.');
      const ok = await createAndOpenDraft({ projectId: origin.projectId, briefId: briefById(briefId) ? briefId : null, format: format || 'bebas', title: `${FORMAT_LABELS[format] || format || 'AI'} · ${fmtDate(new Date().toISOString())}`, content: result.output });
      if (ok) toast('Draft baru dibuat.');
    });
  }
  head.appendChild(actions);
  container.appendChild(head);
  container.classList.toggle('ai-error', !!result.error);
  const pre = document.createElement('pre');
  pre.textContent = result.error ? result.error + (result.prompt ? '\n\nPrompt:\n' + result.prompt : '') : (result.promptOnly ? result.prompt : result.output);
  container.appendChild(pre);
  if (!result.error && !result.promptOnly) loadState().catch(() => {});
}
async function applyText(text, note, source) {
  const target = ed;
  const current = $('d-content').value;
  if (current.trim() && current !== text) {
    await flushDraft({ note, source });
    if (ed !== target) { toast('Draft sudah berganti.'); return false; }
    if ($('d-content').value !== current) { toast('Editor berubah saat menyimpan versi. Coba lagi.'); return false; }
  }
  $('d-content').value = text;
  updateCountersAndLinter();
  markDirty();
  return true;
}
async function runAIToOutput(btn, containerId, args, opts) {
  const orig = btn.textContent; btn.disabled = true; btn.textContent = 'Memproses…';
  const container = $(containerId);
  const epoch = projectEpoch;
  const d = S.drafts.find(x => x.id === ed.id);
  const origin = { projectId: selectedProjectId, ed, title: d ? $('d-title').value || d.title : '' };
  container.classList.remove('hidden', 'ai-error');
  container.innerHTML = `<div class="muted small">Menjalankan ${esc(ENGINE_LABELS[$('engine-select').value] || $('engine-select').value)}…</div>`;
  try {
    const result = await callAI(args);
    if (epoch !== projectEpoch) return toast('Hasil AI dari proyek sebelumnya tersedia di History.');
    showAIOutput(container, result, origin, opts);
  } catch (e) {
    if (epoch === projectEpoch) container.innerHTML = `<div class="muted small">Gagal: ${esc(e.message)}</div>`;
  } finally { btn.disabled = false; btn.textContent = orig; }
}

/* ---------- Chat ---------- */
function renderChatList() {
  const el = $('chat-list');
  const items = S.chats.filter(c => c.projectId === selectedProjectId).slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  el.innerHTML = '';
  if (!items.length) { el.innerHTML = '<div class="muted small">Belum ada percakapan.</div>'; return; }
  items.forEach(c => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'list-btn' + (c.id === selectedChatId ? ' active' : '');
    b.innerHTML = `<div class="lt">${esc(c.title)}</div><div class="lm">${(c.messages || []).length} pesan · ${fmtDate(c.updatedAt)}</div>`;
    b.onclick = () => selectChat(c.id);
    el.appendChild(b);
  });
}
function selectChat(id) {
  selectedChatId = id; persistSelection();
  const c = chat();
  populateBriefSelects();
  if (c && !c.briefId && activeBriefId) $('chat-brief-select').value = activeBriefId;
  $('chat-state').textContent = '';
  renderChatList(); renderChatMessages();
}
const chatStash = {};
let inputChatId = null;
function syncChatInput() {
  if (inputChatId === selectedChatId) return;
  const box = $('chat-input');
  if (inputChatId) { chatStash[inputChatId] = box.value; box.value = chatStash[selectedChatId] || ''; }
  else if (chatStash[selectedChatId]) box.value = chatStash[selectedChatId];
  inputChatId = selectedChatId;
}
function renderChatMessages() {
  syncChatInput();
  const box = $('chat-messages');
  const c = chat();
  $('chat-title').textContent = c ? c.title : 'Pilih atau mulai chat';
  if (!c) { box.innerHTML = '<p class="muted small">Klik "+ Chat baru" untuk memulai percakapan.</p>'; return; }
  if (!c.messages.length) { box.innerHTML = '<p class="muted small">Chat masih kosong. Tulis pesan di bawah.</p>'; return; }
  box.innerHTML = '';
  c.messages.forEach(m => {
    const div = document.createElement('div');
    div.className = 'msg ' + (m.role === 'user' ? 'user' : 'assistant');
    const text = document.createElement('div'); text.textContent = m.content;
    div.appendChild(text);
    const meta = document.createElement('div'); meta.className = 'msg-meta';
    meta.textContent = m.role === 'user' ? `Kamu · ${fmtTime(m.ts)}` : `${ENGINE_LABELS[m.engine] || m.engine || 'AI'} · ${fmtTime(m.ts)}`;
    div.appendChild(meta);
    if (m.role === 'assistant') {
      const acts = document.createElement('div'); acts.className = 'msg-actions';
      const bCopy = document.createElement('button'); bCopy.type = 'button'; bCopy.className = 'btn xs'; bCopy.textContent = 'Salin';
      bCopy.onclick = async () => toast(await copyText(m.content) ? 'Tersalin.' : 'Gagal menyalin.');
      const bSave = document.createElement('button'); bSave.type = 'button'; bSave.className = 'btn xs primary'; bSave.textContent = 'Jadikan draft';
      bSave.onclick = safe(async () => {
        if (c.projectId !== selectedProjectId) return toast('Chat ini milik proyek lain.');
        const br = briefById(c.briefId || $('chat-brief-select').value);
        const ok = await createAndOpenDraft({ projectId: c.projectId, briefId: br ? br.id : null, format: br ? needFormat(br.need) : 'bebas', title: `Chat · ${fmtDate(m.ts)}`, content: m.content });
        if (ok) toast('Tersimpan sebagai draft.');
      }, bSave);
      acts.appendChild(bCopy); acts.appendChild(bSave);
      div.appendChild(acts);
    }
    box.appendChild(div);
  });
  box.scrollTop = box.scrollHeight;
}
async function newChat() {
  if (!project()) return toast('Pilih proyek dulu.');
  const epoch = projectEpoch;
  const c = await post('/api/chats', { projectId: project().id, briefId: activeBriefId || null });
  if (epoch !== projectEpoch) return;
  selectedChatId = c.chat.id; persistSelection();
  await loadState();
  $('chat-input').focus();
}
let chatSending = false;
async function sendChat() {
  if (chatSending) return;
  let c = chat();
  if (!c) {
    if (!project()) return toast('Pilih proyek dulu.');
    const created = await post('/api/chats', { projectId: project().id, briefId: activeBriefId || null });
    selectedChatId = created.chat.id; persistSelection();
    S.chats.push(created.chat); c = created.chat;
  }
  const raw = $('chat-input').value;
  const text = raw.trim();
  if (!text) return toast('Tulis pesan dulu.');
  const engine = $('engine-select').value;
  const state = $('chat-state');
  if (engine === 'prompt') { state.textContent = 'Pilih mesin AI aktif (bukan Prompt Only).'; return; }
  const briefId = $('chat-brief-select').value || null;
  const btn = $('btn-send-chat');
  chatSending = true; btn.disabled = true; state.textContent = 'Mengetik…';
  try {
    await post('/api/chat/send', { chatId: c.id, content: text, engine, model: $('model-select').value || '', briefId });
    if (selectedChatId === c.id) { if ($('chat-input').value === raw) $('chat-input').value = ''; state.textContent = ''; }
    else { if (chatStash[c.id] === raw) delete chatStash[c.id]; toast(`Balasan masuk di "${c.title}".`); }
    if (briefId !== (c.briefId || null)) await put('/api/chats/' + c.id, { briefId });
    await loadState();
  } catch (e) {
    if (selectedChatId === c.id) state.textContent = 'Gagal: ' + e.message;
    toast('AI gagal: ' + e.message.slice(0, 180));
  } finally { chatSending = false; btn.disabled = false; }
}

/* ---------- Drafts ---------- */
function renderDraftList() {
  const el = $('draft-list');
  const items = S.drafts.filter(d => d.projectId === selectedProjectId).slice().reverse();
  el.innerHTML = items.length ? '' : '<div class="muted small">Belum ada draft.</div>';
  items.forEach(d => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'list-btn' + (d.id === selectedDraftId ? ' active' : '');
    b.innerHTML = `<div class="lt">${esc(d.title)}</div><div class="lm">${esc(FORMAT_LABELS[d.format] || d.format)} · ${wordCount(d.content)} kata · ${fmtDate(d.updatedAt)}</div>`;
    b.onclick = () => openDraft(d.id);
    el.appendChild(b);
  });
}
function loadDraftIntoEditor() {
  const d = draft();
  clearTimeout(saveTimer);
  ed = { id: d ? d.id : null, projectId: d ? d.projectId : selectedProjectId, updatedAt: d ? d.updatedAt : null, rev: 0, saved: 0, dead: false };
  $('d-title').value = d ? d.title : '';
  $('d-format').value = d ? d.format : 'sosmed';
  $('d-content').value = d ? d.content : '';
  setSaveState(d ? 'Tersimpan' : '');
  $('d-brief').dataset.key = '';
  populateBriefSelects();
  $('version-compare').classList.add('hidden');
  renderVersions(); updateCountersAndLinter();
}
async function openDraft(id) {
  if (id !== ed.id) {
    if (!await leaveDraft()) return false;
    selectedDraftId = id; persistSelection(); loadDraftIntoEditor(); renderDraftList();
  }
  switchTab('draft');
  return true;
}
async function createAndOpenDraft(data) {
  if (!await leaveDraft()) return false;
  const r = await post('/api/drafts', data);
  await loadState();
  if (r.draft.projectId !== selectedProjectId) return false;
  return openDraft(r.draft.id);
}
async function newDraft(formatOverride = null, briefOverride = undefined) {
  if (!project()) return toast('Pilih proyek dulu.');
  const format = formatOverride || $('new-draft-format').value;
  const bid = briefOverride !== undefined ? briefOverride : (activeBriefId || null);
  const ok = await createAndOpenDraft({ projectId: project().id, briefId: bid, format, title: `${FORMAT_LABELS[format] || format} · ${fmtDate(new Date().toISOString())}`, content: '' });
  if (ok) $('d-content').focus();
}
async function saveDraft(pushVersion = null) {
  if (!ed.id && !$('d-content').value.trim() && !$('d-title').value.trim()) return toast('Buat atau pilih draft dulu.');
  await flushDraft(pushVersion);
  if (pushVersion) toast('Versi tersimpan.');
}
function renderVersions() {
  const el = $('version-list'); const d = draft();
  const badge = $('versions-badge');
  const count = d && d.versions ? d.versions.length : 0;
  if (badge) badge.textContent = count ? String(count) : '';
  if (!count) { el.innerHTML = '<div class="muted small">Belum ada versi tersimpan.</div>'; return; }
  el.innerHTML = '';
  d.versions.slice().reverse().forEach((v, ri) => {
    const idx = d.versions.length - 1 - ri;
    const div = document.createElement('div'); div.className = 'item';
    div.innerHTML = `<div class="item-head">
      <div class="tags"><span class="tag brand">v${idx + 1}</span><b>${esc(v.note || 'Versi manual')}</b></div>
      <div class="head-actions">
        <button class="btn xs" data-action="compare-version" data-idx="${idx}">Bandingkan</button>
        <button class="btn xs primary" data-action="apply-version" data-idx="${idx}">Terapkan</button>
      </div></div>
      <div class="item-meta">${fmtDate(v.ts)}</div>
      <div class="item-body">${esc((v.content || '').slice(0, 400))}${(v.content || '').length > 400 ? '…' : ''}</div>`;
    el.appendChild(div);
  });
}
function diffLines(aText, bText) {
  const a = aText.split('\n'), b = bText.split('\n');
  if (a.length > 500 || b.length > 500) return 'Teks terlalu panjang untuk diff baris.';
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--)
    dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { out.push('  ' + a[i]); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push('- ' + a[i]); i++; }
    else { out.push('+ ' + b[j]); j++; }
  }
  while (i < a.length) out.push('- ' + a[i++]);
  while (j < b.length) out.push('+ ' + b[j++]);
  return out.join('\n');
}

/* ---------- Counters, VO & Linter ---------- */
function updateCountersAndLinter() {
  const text = $('d-content').value;
  const words = wordCount(text);
  const sentences = text.split(/[.!?]+/).filter(s => s.trim()).length;
  $('d-counters').textContent = `${words} kata · ${text.length} kar · ${sentences} kal`;
  const wpm = Number($('vo-wpm').value || 145);
  if (words) {
    const sec = Math.round(words / wpm * 60);
    $('vo-duration').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  } else $('vo-duration').textContent = '0:00';
  runLinter(text);
}
function runLinter(text) {
  const el = $('linter-result');
  const badge = $('linter-badge');
  if (!text.trim()) {
    el.innerHTML = '<span class="muted">Mulai mengetik untuk memeriksa AI-tell, kata terlarang, dan batas karakter.</span>';
    if (badge) { badge.textContent = ''; badge.className = 'tab-badge'; }
    return;
  }
  const issues = [];
  let hasBad = false;
  const tells = [
    [/\bdelve\b/gi, 'delve (AI-tell)'], [/\btapestry\b/gi, 'tapestry (AI-tell)'],
    [/\b(moreover|furthermore)\b/gi, 'moreover/furthermore'], [/\bunlock\b/gi, 'unlock klise'],
    [/\belevate\b/gi, 'elevate klise'], [/\bseamless(?:ly)?\b/gi, 'seamless klise'],
    [/\bgame[- ]changer\b/gi, 'game-changer'], [/take (?:it|your [^.\n]{0,25}) to the next level/gi, 'next level'],
    [/it'?s important to note/gi, 'it is important to note'], [/in today'?s (?:digital|fast-paced)/gi, 'in today digital'],
    [/\bnot (?:just|only)\b[^.\n]{0,60}\bbut\b/gi, 'pola not just... but'],
    [/di era digital/gi, 'di era digital'], [/dalam dunia yang (?:serba|semakin)/gi, 'dalam dunia yang serba'],
    [/tidak hanya\b[^.\n]{0,60}\btetapi juga\b/gi, 'tidak hanya... tetapi juga'],
    [/bukan (?:sekadar|hanya)\b[^.\n]{0,60}(?:melainkan|tapi juga)/gi, 'bukan sekadar... melainkan'],
    [/penting untuk dicatat/gi, 'penting untuk dicatat'], [/tak bisa dipungkiri/gi, 'tak bisa dipungkiri'],
    [/mari kita (?:bedah|selami|jelajahi)/gi, 'mari kita bedah/selami'], [/di tengah (?:maraknya|gempuran)/gi, 'di tengah maraknya'],
  ];
  for (const [re, label] of tells) {
    const ms = [...text.matchAll(re)];
    if (ms.length) {
      const m = ms[0]; const ctx = text.slice(Math.max(0, m.index - 22), m.index + m[0].length + 22).replace(/\n/g, ' ');
      issues.push(`<div><span class="warn">AI-tell</span> ${esc(label)} ×${ms.length} — "…${esc(ctx)}…"</div>`);
    }
  }
  const p = project();
  if (p && p.avoidWords) {
    p.avoidWords.split(',').map(s => s.trim()).filter(Boolean).forEach(w => {
      const rx = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      const ms = [...text.matchAll(rx)];
      if (ms.length) { hasBad = true; issues.push(`<div><span class="bad">Terlarang brand</span> "${esc(w)}" ×${ms.length}</div>`); }
    });
  }
  const br = briefById($('d-brief').value);
  if (br && br.avoid) {
    br.avoid.split(/[,\n]/).map(s => s.trim()).filter(Boolean).forEach(w => {
      if (w.length < 3) return;
      const rx = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      const ms = [...text.matchAll(rx)];
      if (ms.length) { hasBad = true; issues.push(`<div><span class="bad">Terlarang brief</span> "${esc(w)}" ×${ms.length}</div>`); }
    });
  }
  const stop = new Set('yang dan di ke dari untuk dengan adalah ini itu tidak akan pada juga saya kamu kami kita mereka dia ada dapat lebih sangat para the a an and or of to in is are be you your with for on that it this as at by from'.split(' '));
  const freq = {};
  (text.toLowerCase().match(/[a-zà-ÿ']{4,}/g) || []).forEach(w => { if (!stop.has(w)) freq[w] = (freq[w] || 0) + 1; });
  Object.entries(freq).filter(([, n]) => n >= 4).sort((a, b) => b[1] - a[1]).slice(0, 4)
    .forEach(([w, n]) => issues.push(`<div><span class="warn">Berulang</span> "${esc(w)}" ×${n}</div>`));
  const sents = text.split(/[.!?]+/).map(s => s.trim()).filter(Boolean);
  if (sents.length) {
    const lens = sents.map(s => wordCount(s));
    const avg = lens.reduce((a, b) => a + b, 0) / lens.length;
    const longest = Math.max(...lens);
    if (avg > 24) issues.push(`<div><span class="warn">Kalimat panjang</span> rata-rata ${avg.toFixed(0)} kata/kalimat</div>`);
    if (longest > 42) issues.push(`<div><span class="warn">Terlalu panjang</span> kalimat terpanjang ${longest} kata</div>`);
  }
  const excl = (text.match(/!/g) || []).length;
  if (excl > 2) issues.push(`<div><span class="warn">Tanda seru</span> ×${excl}</div>`);
  const fmt = $('d-format').value;
  const lines = text.split('\n').map(s => s.trim()).filter(Boolean);
  if (fmt === 'ooh') {
    const over = lines.filter(l => wordCount(l) > 7);
    if (over.length) issues.push(`<div><span class="warn">OOH</span> ${over.length} baris > 7 kata</div>`);
  }
  let gAdsHtml = '';
  if (fmt === 'google-ads') {
    const g = googleAdsCounter(lines);
    gAdsHtml = g.html;
    if (g.over) hasBad = true;
  }
  const count = issues.length;
  if (badge) {
    badge.textContent = count ? String(count) : '';
    badge.className = 'tab-badge' + (count ? (hasBad ? ' bad' : ' warn') : '');
  }
  el.innerHTML = (count ? issues.join('') : '<span class="good">Bersih — tidak ada AI-tell atau kata terlarang.</span>') + gAdsHtml;
}
function googleAdsCounter(lines) {
  let limit = 30, over = 0;
  const rows = [];
  lines.forEach(line => {
    const head = line.match(/^[#*\s]*(headlines?|judul|deskripsi|descriptions?)\b[^:]{0,30}:?\**$/i);
    if (head) { limit = /^d/i.test(head[1]) ? 90 : 30; return; }
    const t = line.replace(/^(?:[-*•]\s+|\d+[.)]\s+)/, '').replace(/\s*\(\d+(?:\s*(?:karakter|char\w*))?\)$/i, '');
    const bad = t.length > limit;
    if (bad) over++;
    rows.push(`<div><span class="${bad ? 'bad' : 'good'}">${t.length}/${limit}</span> ${esc(t.slice(0, 100))}</div>`);
  });
  if (!rows.length) return { over: 0, html: '' };
  return { over, html: `<div class="mt-2"><span class="${over ? 'bad' : 'good'}">Google Ads</span> ${over ? over + ' baris melebihi batas' : 'semua baris valid'}<div class="ads-count">${rows.join('')}</div></div>` };
}

/* ---------- Research ---------- */
function renderResearch() {
  const el = $('research-list');
  const items = S.research.filter(r => r.projectId === selectedProjectId).slice().reverse();
  el.innerHTML = items.length ? '' : '<div class="muted small">Belum ada catatan riset.</div>';
  items.forEach(r => {
    const div = document.createElement('div'); div.className = 'item';
    div.innerHTML = `<div class="item-head">
      <div class="tags"><span class="tag">${esc(r.kind)}</span><span class="item-title">${esc(r.title)}</span></div>
      <button class="btn xs danger-ghost" data-action="del-research" data-id="${esc(r.id)}">Hapus</button></div>
      ${r.url ? `<div class="item-meta">${safeUrl(r.url) ? `<a href="${esc(safeUrl(r.url))}" target="_blank" rel="noopener noreferrer">${esc(r.url)}</a>` : esc(r.url)}</div>` : ''}
      <div class="item-body">${esc(r.content)}</div><div class="item-meta">${fmtDate(r.createdAt)}</div>`;
    el.appendChild(div);
  });
}
async function addResearch() {
  if (!project()) return toast('Pilih proyek dulu.');
  const content = $('r-content').value.trim();
  if (!content) return toast('Isi catatan dulu.');
  const sent = ['r-content', 'r-title', 'r-url'].map(i => [i, $(i).value]);
  await post('/api/research', { projectId: project().id, kind: $('r-kind').value, title: $('r-title').value || 'Catatan', url: $('r-url').value, content });
  sent.forEach(([i, v]) => { if ($(i).value === v) $(i).value = ''; });
  $('research-form-wrap').classList.add('hidden');
  await loadState(); toast('Catatan tersimpan.');
}
async function fetchTrends() {
  if (!project()) return toast('Pilih proyek dulu.');
  const btn = $('btn-fetch-trends'); btn.disabled = true; btn.textContent = 'Mengambil…';
  const out = $('trend-result'); out.innerHTML = '<div class="muted small">Mengambil Google Trends &amp; web…</div>';
  const epoch = projectEpoch;
  try {
    const r = await post('/api/trends', { keyword: $('trend-keyword').value.trim() || project().niche || '', projectId: project().id });
    let html = '';
    if (r.googleTrends && r.googleTrends.length) {
      html += '<div class="trend-grid">' +
        r.googleTrends.slice(0, 12).map(t => `<div class="trend-cell"><div class="tt">${esc(t.title)}</div><div class="tm">${esc(t.traffic || '')}</div></div>`).join('') + '</div>';
    }
    (r.searches || []).forEach(s => {
      if (!s.results.length) return;
      html += `<div class="search-block"><h4>${esc(s.query)}</h4>` + s.results.map(x =>
        `<div class="search-item">${safeUrl(x.url) ? `<a href="${esc(safeUrl(x.url))}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a>` : esc(x.title)}<div class="snip">${esc(x.snippet)}</div></div>`).join('') + '</div>';
    });
    if (r.errors && r.errors.length) html += '<div class="muted small">' + r.errors.map(esc).join(' · ') + '</div>';
    if (!html) html = '<div class="muted small">Tidak ada hasil.</div>';
    if (epoch === projectEpoch) out.innerHTML = html;
    await loadState();
  } catch (e) { if (epoch === projectEpoch) out.innerHTML = `<div class="muted small">Gagal: ${esc(e.message)}</div>`; }
  finally { btn.disabled = false; btn.textContent = 'Ambil tren'; }
}
async function fetchUrl() {
  if (!project()) return toast('Pilih proyek dulu.');
  const url = $('fetch-url').value.trim(); if (!url) return toast('Tempel URL dulu.');
  const out = $('fetch-result'); const btn = $('btn-fetch-url'); const epoch = projectEpoch;
  btn.disabled = true; out.textContent = 'Mengambil halaman…';
  try {
    const r = await post('/api/fetch-url', { url, projectId: project().id });
    if (epoch === projectEpoch) out.textContent = `Tersimpan: "${r.title || url}" (${(r.text || '').length} karakter).`;
    $('fetch-url').value = '';
    await loadState(); toast('Sumber tersimpan ke riset.');
  } catch (e) {
    if (epoch === projectEpoch) out.textContent = 'Gagal: ' + e.message;
  } finally { btn.disabled = false; }
}

/* ---------- Generator ---------- */
function renderFormatCards() {
  const wrap = $('format-cards'); wrap.innerHTML = '';
  GENERATOR_FORMATS.forEach(f => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'format-card' + (f.key === selectedGenFormat ? ' active' : '');
    b.innerHTML = `<div class="ft">${esc(f.title)}</div><div class="fd">${esc(f.desc)}</div>`;
    b.onclick = () => { selectedGenFormat = f.key; renderFormatCards(); };
    wrap.appendChild(b);
  });
}

/* ---------- Knowledge ---------- */
function renderKnowledge() {
  const today = new Date().toISOString().slice(0, 10);
  const slangEl = $('slang-list');
  slangEl.innerHTML = S.slang.length ? '' : '<div class="muted small">Belum ada istilah slang.</div>';
  S.slang.slice().reverse().forEach(s => {
    const expired = s.expiresAt && s.expiresAt < today;
    const div = document.createElement('div'); div.className = 'item';
    div.innerHTML = `<div class="item-head">
      <div class="tags"><span class="item-title">"${esc(s.term)}"</span>${s.platform ? `<span class="tag">${esc(s.platform)}</span>` : ''}${expired ? '<span class="tag bad">Kedaluwarsa</span>' : s.expiresAt ? `<span class="tag">s/d ${esc(s.expiresAt)}</span>` : ''}</div>
      <button class="btn xs danger-ghost" data-action="del-slang" data-id="${esc(s.id)}">Hapus</button></div>
      <div class="item-body">${esc(s.meaning)}${s.exampleGood ? '\nBenar: ' + esc(s.exampleGood) : ''}${s.exampleBad ? '\nHindari: ' + esc(s.exampleBad) : ''}</div>`;
    slangEl.appendChild(div);
  });
  const swEl = $('swipe-list');
  swEl.innerHTML = S.swipe.length ? '' : '<div class="muted small">Belum ada swipe file.</div>';
  S.swipe.slice().reverse().forEach(s => {
    const div = document.createElement('div'); div.className = 'item';
    div.innerHTML = `<div class="item-head">
      <div class="tags"><span class="tag brand">${esc(FORMAT_LABELS[s.format] || s.format)}</span></div>
      <button class="btn xs danger-ghost" data-action="del-swipe" data-id="${esc(s.id)}">Hapus</button></div>
      <div class="item-body">${esc(s.text)}</div>
      ${s.whyItWorks || s.metric ? `<div class="item-meta">${[s.whyItWorks, s.metric].filter(Boolean).map(esc).join(' · ')}</div>` : ''}`;
    swEl.appendChild(div);
  });
}

/* ---------- History & Logs ---------- */
function renderHistory() {
  const el = $('run-list');
  const runs = S.aiRuns.slice().reverse();
  el.innerHTML = runs.length ? '' : '<div class="muted small">Belum ada riwayat panggilan AI.</div>';
  runs.forEach(r => {
    const d = document.createElement('details'); d.className = 'run-item';
    const br = r.briefId ? briefById(r.briefId) : null;
    d.innerHTML = `<summary>${esc(ENGINE_LABELS[r.engine] || r.engine)} · ${esc(FORMAT_LABELS[r.format] || r.task || 'AI')}${br ? ' · ' + esc(br.title) : ''} · ${fmtDate(r.ts)}${r.ms ? ' · ' + (r.ms / 1000).toFixed(1) + 's' : ''}</summary>
      <pre>${esc(r.output || '(tanpa output)')}</pre>
      <div class="head-actions mt-3"><button class="btn xs" data-action="copy-run" data-id="${esc(r.id)}">Salin</button>
      <button class="btn xs primary" data-action="save-run-draft" data-id="${esc(r.id)}">Jadikan draft</button></div>`;
    el.appendChild(d);
  });
}
async function loadLogs() {
  try {
    const r = await api('/api/logs?lines=250');
    $('log-viewer').textContent = r.lines && r.lines.length ? r.lines.join('\n') : 'Log kosong.';
    $('log-file-label').textContent = r.file ? 'data/logs/' + r.file : '';
    const v = $('log-viewer'); v.scrollTop = v.scrollHeight;
  } catch (e) {
    $('log-viewer').textContent = 'Gagal memuat log: ' + e.message;
  }
}

/* ---------- Settings ---------- */
const MODEL_ENGINES = [
  ['opencode', 'OpenCode (Auto)'],
  ['claude', 'Claude · Anthropic'],
  ['codex', 'OpenAI · Codex'],
  ['openrouter', 'OpenRouter API'],
  ['openai', 'OpenAI API (Direct)'],
  ['anthropic', 'Anthropic API (Direct)'],
];
async function ensureSettingsModelSelects() {
  await loadModels();
  const wrap = $('set-models');
  MODEL_ENGINES.forEach(([key, label]) => {
    let sel = $('set-model-' + key);
    if (!sel) {
      const l = document.createElement('label'); l.className = 'fld';
      const sp = document.createElement('span'); sp.textContent = label; l.appendChild(sp);
      sel = document.createElement('select'); sel.id = 'set-model-' + key;
      l.appendChild(sel); wrap.appendChild(l);
    }
    const current = sel.value || (S.settings.models || {})[key] || '';
    sel.innerHTML = '<option value="">Default</option>';
    const list = (MODELS && MODELS[key]) || [];
    const all = [...list];
    if (current && !all.includes(current)) all.unshift(current);
    all.forEach(m => { const o = document.createElement('option'); o.value = m; o.textContent = m; sel.appendChild(o); });
    if (current) sel.value = current;
  });
  const ph = {
    openrouter: S.settings.hasOpenRouter ? 'Tersimpan — kosongkan bila tidak diubah' : 'sk-or-…',
    openai: S.settings.hasOpenAI ? 'Tersimpan — kosongkan bila tidak diubah' : 'Opsional (OpenAI sudah aktif via Codex)',
    anthropic: S.settings.hasAnthropic ? 'Tersimpan — kosongkan bila tidak diubah' : 'Opsional (Claude sudah aktif via Claude Code)',
  };
  for (const k of ['openrouter', 'openai', 'anthropic']) { const i = $('set-key-' + k); if (i) i.placeholder = ph[k]; }
}
async function saveSettings() {
  const keys = {};
  for (const k of ['openrouter', 'openai', 'anthropic']) {
    const v = $('set-key-' + k).value.trim();
    if (v) keys[k] = v;
  }
  if ($('set-clear-keys').checked) { keys.openrouter = ''; keys.openai = ''; keys.anthropic = ''; }
  const models = {};
  MODEL_ENGINES.forEach(([key]) => { const i = $('set-model-' + key); if (i) models[key] = i.value; });
  await post('/api/settings', { keys, models });
  ['openrouter', 'openai', 'anthropic'].forEach(k => { $('set-key-' + k).value = ''; });
  $('set-clear-keys').checked = false;
  $('settings-saved').textContent = 'Tersimpan · ' + timeNow();
  await loadState(); await loadHealth(); await ensureSettingsModelSelects();
  toast('Pengaturan tersimpan.');
}
async function importKeys() {
  const out = $('import-result'); out.textContent = 'Mencari…';
  try {
    const r = await post('/api/settings/import-local', {});
    out.textContent = r.imported?.length ? 'Terimport: ' + r.imported.join(', ') : 'Tidak ada key baru (CLI tetap aktif).';
    await loadState(); await loadHealth(); await ensureSettingsModelSelects();
  } catch (e) { out.textContent = 'Gagal: ' + e.message; }
}
async function exportProjectMd() {
  if (isDirty()) await flushDraft();
  const p = project(); if (!p) return toast('Pilih proyek dulu.');
  let md = `# ${p.name}\n\n- Klien: ${p.client || '-'}\n- Niche: ${p.niche || '-'}\n- Bahasa: ${p.language || '-'}\n- Platform: ${(p.platforms || []).join(', ')}\n\n## Audiens\n${p.audience || '-'}\n\n## Fakta Produk\n${p.productFacts || '-'}\n\n## Brand Voice\n${p.brandVoice || '-'}\n\n## Kata Dihindari\n${p.avoidWords || '-'}\n`;
  md += '\n## Briefs\n' + S.briefs.filter(b => b.projectId === p.id).map(b => `### ${b.title} (${needLabel(b.need)})\nGoal: ${b.goal || '-'}\nAngle: ${b.angle || '-'}\nCTA: ${b.cta || '-'}\n`).join('\n');
  md += '\n## Riset\n' + S.research.filter(r => r.projectId === p.id).map(r => `### [${r.kind}] ${r.title}\n${r.content}\n`).join('\n');
  md += '\n## Drafts\n' + S.drafts.filter(d => d.projectId === p.id).map(d => `### ${d.title} (${FORMAT_LABELS[d.format] || d.format})\n\n${d.content}\n`).join('\n');
  downloadFile(p.name.replace(/[^\w-]+/g, '-').toLowerCase() + '.md', md);
}

/* ---------- Navigation ---------- */
function switchTab(name) {
  currentTab = name;
  document.querySelectorAll('#side-nav .nav-item').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
  document.querySelectorAll('.tabpage').forEach(p => p.classList.toggle('active', p.id === 'tab-' + name));
  const crumb = $('crumb-page'); if (crumb) crumb.textContent = PAGE_LABELS[name] || name;
  closeMobileSidebar();
  if (name === 'chat') { renderChatList(); renderChatMessages(); }
  if (name === 'dashboard') renderDashboard();
  window.scrollTo({ top: 0 });
}

/* ---------- Dashboard ---------- */
function renderDashboard() {
  const p = project();
  const briefs = projectBriefs();
  const drafts = S.drafts.filter(d => d.projectId === selectedProjectId);
  const research = S.research.filter(r => r.projectId === selectedProjectId);
  const chats = S.chats.filter(c => c.projectId === selectedProjectId);
  const runs = S.aiRuns.filter(r => r.projectId === selectedProjectId);
  const setCount = (id, n) => { const el = $(id); if (el) el.textContent = n ? String(n) : ''; };
  setCount('nav-count-project', S.projects.length);
  setCount('nav-count-briefs', briefs.length);
  setCount('nav-count-chats', chats.length);
  setCount('nav-count-drafts', drafts.length);
  setCount('nav-count-research', research.length);

  if (!p) {
    $('dash-stats').innerHTML = '<div class="stat-card"><div class="stat-label">Proyek</div><div class="stat-value">0</div><div class="stat-sub">Buat proyek baru di sidebar</div></div>';
    $('dash-active-brief').innerHTML = '<div class="muted small">Belum ada proyek.</div>';
    $('dash-needs').innerHTML = '';
    $('dash-recent-drafts').innerHTML = '<div class="muted small">Belum ada draft.</div>';
    $('dash-recent-runs').innerHTML = '<div class="muted small">Belum ada aktivitas AI.</div>';
    return;
  }

  const ab = activeBrief();
  const latestDraft = drafts.slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
  $('dash-stats').innerHTML = [
    ['briefs', 'Briefs', briefs.length, ab ? `Aktif: ${ab.title}` : 'Belum ada brief aktif'],
    ['draft', 'Drafts', drafts.length, latestDraft ? `Terakhir: ${fmtDate(latestDraft.updatedAt)}` : 'Belum ada draft'],
    ['research', 'Riset', research.length, 'Tren, kompetitor & suara audiens'],
    ['chat', 'AI Chat & Runs', chats.length, `${runs.length} output AI tercatat`],
  ].map(([tab, label, val, sub]) =>
    `<button type="button" class="stat-card" data-goto="${tab}"><div class="stat-label">${esc(label)}</div><div class="stat-value">${val}</div><div class="stat-sub">${esc(sub)}</div></button>`
  ).join('');

  if (ab) {
    $('dash-active-brief').innerHTML = `<div class="active-brief-box">
      <div class="tags"><span class="tag brand">${esc(needLabel(ab.need))}</span>${ab.channel ? `<span class="tag">${esc(ab.channel)}</span>` : ''}<span class="tag ok">${esc(ab.status || 'active')}</span></div>
      <div class="ab-title">${esc(ab.title)}</div>
      ${ab.goal ? `<p class="ab-detail">${esc(ab.goal)}</p>` : ''}
      ${(ab.angle || ab.cta) ? `<dl class="ab-kv">${ab.angle ? `<dt>Angle</dt><dd>${esc(ab.angle)}</dd>` : ''}${ab.cta ? `<dt>CTA</dt><dd>${esc(ab.cta)}</dd>` : ''}</dl>` : ''}
      <div class="ab-actions">
        <button type="button" class="btn sm primary" data-action="ab-to-draft" data-id="${esc(ab.id)}">Tulis Draft</button>
        <button type="button" class="btn sm" data-action="brief-to-generator" data-id="${esc(ab.id)}">Generator</button>
        <button type="button" class="btn sm" data-goto="chat">Diskusi di Chat</button>
      </div>
    </div>`;
  } else {
    $('dash-active-brief').innerHTML = `<div class="stack-2"><div class="muted small">Belum ada brief aktif untuk proyek ini.</div><div><button type="button" class="btn sm primary" data-action="dash-new-brief">+ Buat brief pertama</button></div></div>`;
  }

  const groups = {};
  Object.values(NEEDS()).forEach(n => { groups[n.group] = 0; });
  briefs.forEach(b => { const g = needGroup(b.need); groups[g] = (groups[g] || 0) + 1; });
  const filled = Object.values(groups).filter(n => n > 0).length;
  if ($('dash-needs-summary')) $('dash-needs-summary').textContent = `${filled}/${Object.keys(groups).length} kelompok terisi`;
  $('dash-needs').innerHTML = Object.entries(groups).map(([g, n]) =>
    `<button type="button" class="need-row${n ? ' has-items' : ''}" data-action="dash-goto-briefs"><span class="need-name">${esc(g)}</span><span class="need-count">${n}</span></button>`
  ).join('');

  const rd = drafts.slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, 5);
  $('dash-recent-drafts').innerHTML = rd.length ? rd.map(d =>
    `<button type="button" class="mini-item" data-action="open-draft" data-id="${esc(d.id)}">
      <div class="mini-main"><div class="mini-title">${esc(d.title)}</div><div class="mini-meta">${esc(FORMAT_LABELS[d.format] || d.format)} · ${wordCount(d.content)} kata</div></div>
      <span class="mini-right">${fmtDate(d.updatedAt)}</span>
    </button>`
  ).join('') : '<div class="muted small">Belum ada draft. Klik "+ Draft baru" di atas.</div>';

  const rr = runs.slice().reverse().slice(0, 5);
  $('dash-recent-runs').innerHTML = rr.length ? rr.map(r =>
    `<button type="button" class="mini-item" data-goto="history">
      <div class="mini-main"><div class="mini-title">${esc(ENGINE_LABELS[r.engine] || r.engine)} · ${esc(FORMAT_LABELS[r.format] || r.task || 'AI')}</div><div class="mini-meta">${esc(String(r.output || '').replace(/\s+/g, ' ').slice(0, 80))}</div></div>
      <span class="mini-right">${fmtDate(r.ts)}</span>
    </button>`
  ).join('') : '<div class="muted small">Belum ada panggilan AI pada proyek ini.</div>';
}

/* ---------- Communiverse-Style On-Demand Contextual Tutorial ---------- */
const TOURS = {
  app: [
    ['#proj-wrap', 'Proyek Aktif', 'Ganti brand/klien atau buat proyek baru dari sini. Semua brief, draft, dan chat mengikuti proyek aktif.'],
    ['#side-nav', 'Navigasi Terstruktur', 'Workspace untuk konteks brand & brief, Create untuk menulis bersama AI, Library untuk riset & kamus slang.'],
    ['#ai-bar', 'Mesin AI & Model', 'Claude (Anthropic) dan OpenAI (Codex) berjalan langsung dari login laptopmu. Klik titik status untuk detail semua mesin.'],
    ['#theme-btn', 'Tema Terang & Gelap', 'Ganti mode tampilan kapan saja dari tombol ini.'],
  ],
  dashboard: [
    ['#dash-stats', 'Ringkasan Proyek', 'Klik kartu metrik untuk langsung lompat ke Briefs, Drafts, Research, atau AI Chat.'],
    ['#dash-active-brief', 'Brief Aktif', 'Brief inilah yang otomatis ikut dikirim ke AI setiap kali kamu chat, generate, atau menulis di Draft Studio.'],
    ['#dash-recent-drafts', 'Lanjutkan Menulis', 'Buka kembali draft terakhir langsung di Draft Studio.'],
  ],
  project: [
    ['#f-name', 'Identitas Brand', 'Nama proyek, klien, niche, dan platform utama sebagai konteks dasar.'],
    ['#f-facts', 'Fakta Produk', 'Satu-satunya sumber klaim yang boleh dipakai AI agar hasil copy tidak mengarang fakta.'],
  ],
  briefs: [
    ['#btn-toggle-brief-form', 'Buat Brief Spesifik', 'Satu brief untuk satu channel/kebutuhan. Form disembunyikan sampai kamu butuh.'],
    ['#brief-list', 'Aktifkan untuk AI', 'Klik "Jadikan aktif" pada brief yang sedang dikerjakan supaya AI otomatis membacanya.'],
  ],
  chat: [
    ['#chat-brief-select', 'Konteks Brief', 'Pilih brief spesifik agar diskusi fokus, atau Project only untuk konteks brand umum.'],
    ['#chat-input', 'Sparring Cepat', 'Tekan Ctrl+Enter untuk kirim. Balasan AI bisa langsung dijadikan draft.'],
  ],
  draft: [
    ['#d-content', 'Editor Autosave', 'Ketikan otomatis tersimpan. Gunakan "Simpan versi" sebelum rewrite besar.'],
    ['#draft-subtabs', 'AI, Linter & Versi', 'Beralih antar AI Assistant, Linter real-time (AI-tell & batas karakter), dan riwayat versi di satu panel.'],
  ],
  generator: [
    ['#format-cards', 'Pilih Format', 'Setiap format sudah membawa aturan bawaan (VO 3 detik, Google Ads 30/90 kar, OOH 3–7 kata).'],
    ['#btn-run-generator', 'Generate', 'Hasil bisa langsung disimpan menjadi draft untuk dipoles di Draft Studio.'],
  ],
  research: [
    ['#btn-fetch-trends', 'Tren & URL', 'Tarik Google Trends Indonesia atau teks halaman kompetitor langsung ke catatan proyek.'],
    ['#btn-synthesize', 'Sintesis Angle', 'Ubah kumpulan catatan riset menjadi daftar pain point dan kandidat angle.'],
  ],
  knowledge: [
    ['#slang-list', 'Kamus Slang', 'Slang aktif dibaca AI. Beri tanggal kedaluwarsa agar slang basi tidak ikut terpakai.'],
    ['#swipe-list', 'Swipe File', 'Simpan copy terbaikmu sendiri sebagai referensi ritme dan gaya.'],
  ],
  methodology: [
    ['.prose-card', 'Buku Aturan', 'Ringkasan aturan format, anti-slop, dan kepatuhan yang tertanam di prompt Coopy.'],
  ],
  history: [
    ['#history-subtabs', 'Riwayat & Log', 'Lihat semua output AI terdahulu atau cek log server lokal di tab terpisah.'],
  ],
};

const TOUR = { steps: [], i: 0, el: null, timer: 0, onResize: null };
const tourShown = (el) => { const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(el).visibility !== 'hidden'; };
function startTour(id) {
  tourClose();
  closeAllPopovers();
  const steps = (TOURS[id] || []).filter(([sel]) => !sel || (document.querySelector(sel) && tourShown(document.querySelector(sel))));
  if (!steps.length) return toast('Tidak ada panduan untuk bagian ini.');
  const el = document.createElement('div');
  el.className = 'tour';
  el.innerHTML = `<div class="tour-hole"></div><div class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title" tabindex="-1">
    <div class="tour-count"></div><h3 id="tour-title"></h3><p id="tour-text"></p>
    <div class="tour-nav"><button class="tour-link" type="button" data-t="skip">Tutup</button><span class="grow"></span>
      <button class="btn xs" type="button" data-t="back">Kembali</button><button class="btn xs primary" type="button" data-t="next">Lanjut</button></div></div>`;
  document.body.appendChild(el);
  Object.assign(TOUR, { steps, i: 0, el });
  el.onclick = (e) => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    if (b.dataset.t === 'next') tourMove(1);
    else if (b.dataset.t === 'back') tourMove(-1);
    else tourClose();
  };
  TOUR.onResize = () => tourPlace();
  window.addEventListener('resize', TOUR.onResize);
  tourShow();
}
function tourMove(d) {
  if (TOUR.i + d >= TOUR.steps.length) return tourClose();
  TOUR.i = Math.max(0, TOUR.i + d);
  tourShow();
}
function tourShow() {
  if (!TOUR.el) return;
  const [sel, title, text] = TOUR.steps[TOUR.i];
  const last = TOUR.i === TOUR.steps.length - 1;
  TOUR.el.querySelector('.tour-count').textContent = `${TOUR.i + 1} / ${TOUR.steps.length}`;
  TOUR.el.querySelector('#tour-title').textContent = title;
  TOUR.el.querySelector('#tour-text').textContent = text;
  TOUR.el.querySelector('[data-t="back"]').hidden = TOUR.i === 0;
  TOUR.el.querySelector('[data-t="next"]').textContent = last ? 'Selesai' : 'Lanjut';
  TOUR.el.querySelector('[data-t="skip"]').hidden = last;
  const target = sel ? document.querySelector(sel) : null;
  if (target && !target.closest('#sidebar, #topbar')) target.scrollIntoView({ behavior: 'instant', block: 'center' });
  clearTimeout(TOUR.timer);
  TOUR.timer = setTimeout(tourPlace, 120);
  requestAnimationFrame(tourPlace);
  TOUR.el.querySelector('[data-t="next"]')?.focus({ preventScroll: true });
}
function tourPlace() {
  if (!TOUR.el) return;
  const hole = TOUR.el.querySelector('.tour-hole');
  const card = TOUR.el.querySelector('.tour-card');
  const [sel] = TOUR.steps[TOUR.i];
  const target = sel ? document.querySelector(sel) : null;
  const W = document.documentElement.clientWidth, H = document.documentElement.clientHeight;
  const narrow = W <= 640, gap = 12, pad = 6;
  card.classList.toggle('sheet', narrow);
  card.style.left = card.style.top = '';
  const cw = card.offsetWidth, ch = card.offsetHeight;
  if (!target) {
    Object.assign(hole.style, { left: `${W / 2}px`, top: `${H / 2}px`, width: '0px', height: '0px', borderWidth: '0px' });
    if (!narrow) Object.assign(card.style, { left: `${Math.max(12, (W - cw) / 2)}px`, top: `${Math.max(12, (H - ch) / 2)}px` });
    return;
  }
  const r = target.getBoundingClientRect();
  const left = Math.max(4, r.left - pad), top = Math.max(4, r.top - pad);
  const right = Math.min(W - 4, r.right + pad), bottom = Math.min(H - 4, Math.max(r.bottom + pad, top + 36));
  Object.assign(hole.style, { left: `${left}px`, top: `${top}px`, width: `${Math.max(0, right - left)}px`, height: `${bottom - top}px`, borderWidth: '2px' });
  if (narrow) return;
  const cx = (x) => Math.max(12, Math.min(W - cw - 12, x));
  const cy = (y) => Math.max(12, Math.min(H - ch - 12, y));
  let x, y;
  if (H - bottom >= ch + gap + 8) { x = cx(left); y = bottom + gap; }
  else if (top >= ch + gap + 8) { x = cx(left); y = top - ch - gap; }
  else if (W - right >= cw + gap + 8) { x = right + gap; y = cy(top); }
  else if (left >= cw + gap + 8) { x = left - cw - gap; y = cy(top); }
  else { x = W - cw - 20; y = H - ch - 20; }
  Object.assign(card.style, { left: `${x}px`, top: `${y}px` });
}
function tourClose() {
  if (TOUR.el) TOUR.el.remove();
  TOUR.el = null;
  clearTimeout(TOUR.timer);
  if (TOUR.onResize) { window.removeEventListener('resize', TOUR.onResize); TOUR.onResize = null; }
}

/* ---------- Global Click Delegation ---------- */
document.addEventListener('click', async (e) => {
  if (!e.target.closest('#proj-wrap, .ai-status-wrap, #tour-help')) closeAllPopovers();

  const gotoBtn = e.target.closest('[data-goto]');
  if (gotoBtn) { switchTab(gotoBtn.dataset.goto); return; }

  const btn = e.target.closest('[data-action]'); if (!btn) return;
  const { action, id, idx } = btn.dataset;
  try {
    if (action === 'del-research') { if (confirm('Hapus catatan riset ini?')) { await del('/api/research/' + id); await loadState(); } }
    if (action === 'del-slang') { if (confirm('Hapus istilah slang ini?')) { await del('/api/slang/' + id); await loadState(); } }
    if (action === 'del-swipe') { if (confirm('Hapus dari swipe file?')) { await del('/api/swipe/' + id); await loadState(); } }
    if (action === 'del-brief') {
      const b = briefById(id);
      if (confirm(`Hapus brief "${b ? b.title : ''}"?`)) {
        await del('/api/briefs/' + id);
        if (editingBriefId === id) resetBriefForm(true);
        if (activeBriefId === id) { activeBriefId = null; persistSelection(); }
        await loadState(); toast('Brief dihapus.');
      }
    }
    if (action === 'set-active-brief') {
      activeBriefId = id; persistSelection();
      $('gen-brief-select').dataset.key = '';
      await loadState(); toast('Brief aktif diperbarui.');
    }
    if (action === 'edit-brief') {
      const b = briefById(id); if (!b) return;
      if (briefDirty && !confirm('Perubahan form brief belum disimpan. Ganti dengan brief ini?')) return;
      openBriefForm(b);
    }
    if (action === 'brief-to-generator') {
      const b = briefById(id); if (!b) return;
      activeBriefId = id; persistSelection();
      $('gen-brief-select').value = id;
      const fmt = needFormat(b.need);
      if (GENERATOR_FORMATS.some(f => f.key === fmt)) { selectedGenFormat = fmt; renderFormatCards(); }
      switchTab('generator');
    }
    if (action === 'ab-to-draft') {
      const b = briefById(id);
      await newDraft(b ? needFormat(b.need) : null, b ? b.id : null);
    }
    if (action === 'dash-new-brief') { switchTab('briefs'); openBriefForm(null); }
    if (action === 'dash-goto-briefs') { switchTab('briefs'); }
    if (action === 'open-draft') await openDraft(id);
    if (action === 'copy-run') { const r = S.aiRuns.find(x => x.id === id); if (r) toast(await copyText(r.output) ? 'Tersalin.' : 'Gagal menyalin.'); }
    if (action === 'save-run-draft') {
      const r = S.aiRuns.find(x => x.id === id); if (!r) return;
      if (!S.projects.some(p => p.id === r.projectId)) return toast('Proyek asal sudah dihapus.');
      if (!await selectProject(r.projectId)) return;
      const ok = await createAndOpenDraft({ projectId: r.projectId, briefId: briefById(r.briefId) ? r.briefId : null, format: r.format || 'bebas', title: `Riwayat AI · ${fmtDate(r.ts)}`, content: r.output });
      if (ok) toast('Tersimpan sebagai draft.');
    }
    if (action === 'apply-version') {
      const d = draft(); const v = d && d.id === ed.id && d.versions[Number(idx)]; if (!v) return;
      if (await applyText(v.content, 'Sebelum menerapkan versi lama', 'pre-version-apply')) toast('Versi diterapkan.');
    }
    if (action === 'compare-version') {
      const d = draft(); const v = d && d.versions[Number(idx)]; if (!v) return;
      const pre = $('version-compare');
      pre.textContent = `Versi v${Number(idx) + 1} (-) vs editor sekarang (+)\n\n` + diffLines(v.content || '', $('d-content').value);
      pre.classList.remove('hidden'); pre.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  } catch (err) { toast('Error: ' + err.message); }
});

/* ---------- Wiring ---------- */
function wireSubtabs(containerId, attr, prefix, onChange = null) {
  const wrap = $(containerId); if (!wrap) return;
  wrap.addEventListener('click', (e) => {
    const b = e.target.closest('[' + attr + ']'); if (!b) return;
    const val = b.getAttribute(attr);
    wrap.querySelectorAll('.sec-tab').forEach(x => x.classList.toggle('active', x === b));
    wrap.parentElement.querySelectorAll('.subpane').forEach(p => p.classList.toggle('active', p.id === prefix + val));
    if (onChange) onChange(val);
  });
}

function wire() {
  // Navigation
  document.querySelectorAll('#side-nav .nav-item').forEach(t => { t.onclick = () => switchTab(t.dataset.tab); });

  // Theme & Sidebar Collapse
  syncThemeIcon();
  $('theme-btn').onclick = toggleTheme;
  syncSidebarCollapseBtn();
  $('sidebar-collapse').onclick = () => {
    const mini = document.documentElement.classList.toggle('sb-mini');
    localStorage.setItem('coopy_sb_mini', mini ? '1' : '0');
    syncSidebarCollapseBtn();
  };
  $('menu-btn').onclick = openMobileSidebar;
  $('sidebar-close').onclick = closeMobileSidebar;
  $('sidebar-backdrop').onclick = closeMobileSidebar;

  // Popovers (Project Switcher, Engine Status, Tutorial Menu)
  $('btn-project-switcher').onclick = (e) => {
    e.stopPropagation();
    const pop = $('project-popover');
    const willOpen = pop.classList.contains('hidden');
    closeAllPopovers(willOpen ? 'project-popover' : null);
    pop.classList.toggle('hidden', !willOpen);
    $('btn-project-switcher').setAttribute('aria-expanded', String(willOpen));
  };
  $('status-pill').onclick = (e) => {
    e.stopPropagation();
    const pop = $('engine-popover');
    const willOpen = pop.classList.contains('hidden');
    closeAllPopovers(willOpen ? 'engine-popover' : null);
    pop.classList.toggle('hidden', !willOpen);
    $('status-pill').setAttribute('aria-expanded', String(willOpen));
  };
  $('tour-btn').onclick = (e) => {
    e.stopPropagation();
    const pop = $('tour-menu');
    const willOpen = pop.classList.contains('hidden');
    closeAllPopovers(willOpen ? 'tour-menu' : null);
    pop.classList.toggle('hidden', !willOpen);
    $('tour-btn').setAttribute('aria-expanded', String(willOpen));
  };
  $('tour-menu').addEventListener('click', (e) => {
    const item = e.target.closest('[data-tour]'); if (!item) return;
    closeAllPopovers();
    startTour(item.dataset.tour === 'app' ? 'app' : currentTab);
  });
  $('btn-start-tour').onclick = () => { closeMobileSidebar(); startTour(currentTab); };
  $('btn-pop-settings').onclick = () => { closeAllPopovers(); openSettingsModal(); };

  // Projects
  $('btn-new-project').onclick = safe(async () => {
    closeAllPopovers();
    if (!await confirmLeaveProject()) return;
    const p = await post('/api/projects', { name: 'Proyek baru · ' + new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) });
    if (!await leaveDraft()) return;
    selectedProjectId = p.project.id; selectedDraftId = null; selectedChatId = null; activeBriefId = null;
    persistSelection(); resetProjectPanels();
    await loadState(); loadDraftIntoEditor(); switchTab('project');
    toast('Proyek baru dibuat.');
  }, $('btn-new-project'));
  $('btn-save-brief').onclick = safe(saveBrandContext, $('btn-save-brief'));
  $('btn-delete-project').onclick = safe(async () => {
    const p = project(); if (!p) return;
    if (!confirm(`Hapus proyek "${p.name}" beserta semua data di dalamnya?`)) return;
    const target = ed; target.dead = true; clearTimeout(saveTimer);
    try { await saveChain; await del('/api/projects/' + p.id); }
    catch (e) { target.dead = false; throw e; }
    brandDirtyFor = null; resetBriefForm(true); resetProjectPanels();
    selectedProjectId = null; selectedDraftId = null; selectedChatId = null; activeBriefId = null; persistSelection();
    try { await loadState(); } finally { loadDraftIntoEditor(); }
    toast('Proyek dihapus.');
  }, $('btn-delete-project'));

  // Export & Import
  $('btn-export-project').onclick = safe(exportProjectMd, $('btn-export-project'));
  $('btn-export-project-modal').onclick = safe(exportProjectMd, $('btn-export-project-modal'));
  $('btn-export-data').onclick = safe(async () => {
    if (isDirty()) await flushDraft();
    const r = await api('/api/export');
    downloadFile(`coopy-data-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(r.data, null, 2), 'application/json');
    toast('Data diekspor.');
  }, $('btn-export-data'));
  $('btn-import-data').onclick = () => $('import-file').click();
  $('import-file').onchange = safe(async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    let data;
    try { data = JSON.parse(await file.text()); } catch { throw new Error('File bukan JSON valid.'); }
    if (data && data.data) data = data.data;
    if (!confirm(`Import "${file.name}"? Seluruh data saat ini akan diganti.`)) return;
    if (!await confirmLeaveProject()) return;
    await post('/api/import', { data });
    ed.dead = true; clearTimeout(saveTimer); resetProjectPanels();
    try { await loadState(); } finally { loadDraftIntoEditor(); }
    $('settings-modal').classList.add('hidden');
    toast('Data berhasil diimport.');
  });

  // AI Engine controls
  $('btn-refresh-health').onclick = async () => { await loadHealth(); toast('Status AI diperbarui.'); };
  $('engine-select').onchange = async (e) => {
    localStorage.setItem('coopy_engine', e.target.value);
    updateStatusPill();
    await refreshModelOptions(e.target.value);
  };
  $('model-select').onchange = (e) => {
    localStorage.setItem('coopy_model_' + $('engine-select').value, e.target.value);
  };

  // Dashboard quick actions
  $('qa-new-brief').onclick = () => { switchTab('briefs'); openBriefForm(null); };
  $('qa-new-draft').onclick = safe(() => newDraft(), $('qa-new-draft'));

  // Settings modal
  const openSettingsModal = async () => {
    closeMobileSidebar();
    await ensureSettingsModelSelects();
    $('settings-modal').classList.remove('hidden');
  };
  $('btn-open-settings').onclick = openSettingsModal;
  $('btn-close-settings').onclick = () => $('settings-modal').classList.add('hidden');
  $('settings-modal').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.classList.add('hidden'); });
  $('btn-save-settings').onclick = safe(saveSettings, $('btn-save-settings'));
  $('btn-import-keys').onclick = importKeys;

  // Subtabs
  wireSubtabs('draft-subtabs', 'data-subtab', 'subpane-');
  wireSubtabs('history-subtabs', 'data-hsub', 'hsub-', (v) => { if (v === 'logs') loadLogs(); });
  wireSubtabs('settings-subtabs', 'data-ssub', 'ssub-');

  // Briefs
  $('btn-toggle-brief-form').onclick = () => {
    const wrap = $('brief-form-wrap');
    if (wrap.classList.contains('hidden')) openBriefForm(null);
    else resetBriefForm(true);
  };
  $('btn-close-brief-form').onclick = () => resetBriefForm(true);
  $('btn-cancel-brief-edit').onclick = () => resetBriefForm(true);
  $('brief-form').addEventListener('submit', saveBriefForm);
  $('btn-auto-title').onclick = () => { autoTitle(); briefDirty = true; briefRev++; };
  $('b-need').addEventListener('change', (e) => {
    const n = NEEDS()[e.target.value];
    if (n && n.channel && !$('b-channel').value) $('b-channel').value = n.channel;
  });
  $('brief-status-filter').addEventListener('click', (e) => {
    const b = e.target.closest('[data-filter]'); if (!b) return;
    briefFilter = b.dataset.filter;
    $('brief-status-filter').querySelectorAll('.pill-tab').forEach(x => x.classList.toggle('active', x === b));
    renderBriefs();
  });

  // Chat
  $('btn-new-chat').onclick = safe(newChat, $('btn-new-chat'));
  $('btn-send-chat').onclick = sendChat;
  $('chat-input').addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); if (!e.repeat) sendChat(); }
  });
  $('btn-delete-chat').onclick = safe(async () => {
    const c = chat(); if (!c) return;
    if (!confirm(`Hapus chat "${c.title}"?`)) return;
    await del('/api/chats/' + c.id);
    selectedChatId = null; persistSelection();
    await loadState(); toast('Chat dihapus.');
  }, $('btn-delete-chat'));
  $('chat-brief-select').addEventListener('change', safe(async (e) => {
    const c = chat(); if (!c) return;
    await put('/api/chats/' + c.id, { briefId: e.target.value || null });
    await loadState();
  }));

  // Research & Knowledge toggleable forms
  $('btn-toggle-research-form').onclick = () => $('research-form-wrap').classList.toggle('hidden');
  $('btn-cancel-research-form').onclick = () => $('research-form-wrap').classList.add('hidden');
  $('btn-toggle-slang-form').onclick = () => $('slang-form-wrap').classList.toggle('hidden');
  $('btn-cancel-slang-form').onclick = () => $('slang-form-wrap').classList.add('hidden');
  $('btn-toggle-swipe-form').onclick = () => $('swipe-form-wrap').classList.toggle('hidden');
  $('btn-cancel-swipe-form').onclick = () => $('swipe-form-wrap').classList.add('hidden');

  $('btn-add-research').onclick = safe(addResearch, $('btn-add-research'));
  $('btn-fetch-trends').onclick = fetchTrends;
  $('btn-fetch-url').onclick = safe(fetchUrl);
  $('btn-synthesize').onclick = (e) => {
    if (!project()) return toast('Pilih proyek dulu.');
    const input = S.research.filter(r => r.projectId === project().id).slice(-12)
      .map(r => `[${r.kind}] ${r.title}\n${r.content}`).join('\n\n');
    if (!input.trim()) return toast('Belum ada catatan riset untuk disintesis.');
    runAIToOutput(e.currentTarget, 'research-ai-output', { task: 'research-synthesis', format: '', briefId: activeBriefId || null, instruction: '', inputText: input }, { format: 'bebas', briefId: activeBriefId || null });
  };

  // Draft Studio
  $('btn-new-draft').onclick = safe(() => newDraft(), $('btn-new-draft'));
  $('btn-save-draft').onclick = safe(() => saveDraft(), $('btn-save-draft'));
  $('btn-save-version').onclick = safe(() => saveDraft({ note: 'Simpan manual', source: 'editor' }), $('btn-save-version'));
  $('btn-copy-draft').onclick = async () => toast(await copyText($('d-content').value) ? 'Tersalin.' : 'Gagal menyalin.');
  $('btn-download-draft').onclick = () => {
    const d = draft();
    downloadFile(((d && d.title) || 'draft').replace(/[^\w-]+/g, '-').toLowerCase() + '.md', `# ${$('d-title').value || 'Draft'}\n\n${$('d-content').value}`);
  };
  $('btn-delete-draft').onclick = safe(async () => {
    const d = draft(); if (!d) return;
    if (!confirm(`Hapus draft "${d.title}"?`)) return;
    const target = ed; target.dead = true; clearTimeout(saveTimer);
    try { await saveChain; await del('/api/drafts/' + d.id); }
    catch (e) { target.dead = false; throw e; }
    if (ed === target) selectedDraftId = null;
    persistSelection();
    try { await loadState(); } finally { if (ed === target) loadDraftIntoEditor(); }
    toast('Draft dihapus.');
  }, $('btn-delete-draft'));
  $('btn-run-ai-draft').onclick = (e) => {
    const briefId = $('d-brief').value || activeBriefId || null;
    runAIToOutput(e.currentTarget, 'ai-output-draft',
      { task: $('ai-task').value, format: $('d-format').value, briefId, instruction: $('ai-instruction').value.trim(), inputText: $('d-content').value },
      { format: $('d-format').value, briefId, canApplyToEditor: true });
  };
  $('d-content').addEventListener('input', () => { updateCountersAndLinter(); markDirty(); });
  $('d-title').addEventListener('input', markDirty);
  $('vo-wpm').addEventListener('change', updateCountersAndLinter);
  ['d-format', 'd-brief'].forEach(i => $(i).addEventListener('change', () => { updateCountersAndLinter(); markDirty(); }));

  // Generator
  renderFormatCards();
  $('gen-brief-select').addEventListener('change', (e) => {
    const b = briefById(e.target.value);
    if (b) {
      activeBriefId = b.id; persistSelection();
      const fmt = needFormat(b.need);
      if (GENERATOR_FORMATS.some(f => f.key === fmt)) { selectedGenFormat = fmt; renderFormatCards(); }
    }
  });
  $('btn-run-generator').onclick = (e) => {
    const briefId = $('gen-brief-select').value || null;
    runAIToOutput(e.currentTarget, 'ai-output-generator',
      { task: 'draft', format: selectedGenFormat, briefId, instruction: $('gen-instruction').value.trim(), inputText: $('gen-input').value },
      { format: selectedGenFormat, briefId });
  };

  // Knowledge
  $('btn-add-slang').onclick = safe(async () => {
    if (!$('s-term').value.trim()) return toast('Istilah slang wajib diisi.');
    await post('/api/slang', { term: $('s-term').value, meaning: $('s-meaning').value, exampleGood: $('s-good').value, exampleBad: $('s-bad').value, platform: $('s-platform').value, expiresAt: $('s-expires').value });
    ['s-term', 's-meaning', 's-good', 's-bad', 's-platform', 's-expires'].forEach(i => { $(i).value = ''; });
    $('slang-form-wrap').classList.add('hidden');
    await loadState(); toast('Slang tersimpan.');
  }, $('btn-add-slang'));
  $('btn-add-swipe').onclick = safe(async () => {
    if (!$('sw-text').value.trim()) return toast('Teks copy wajib diisi.');
    await post('/api/swipe', { projectId: null, format: $('sw-format').value, text: $('sw-text').value, whyItWorks: $('sw-why').value, metric: $('sw-metric').value });
    ['sw-text', 'sw-why', 'sw-metric'].forEach(i => { $(i).value = ''; });
    $('swipe-form-wrap').classList.add('hidden');
    await loadState(); toast('Swipe file tersimpan.');
  }, $('btn-add-swipe'));

  // History logs
  $('btn-refresh-logs').onclick = loadLogs;

  // Dirty tracking & keyboard shortcuts
  ['input', 'change'].forEach(type => {
    $('tab-project').addEventListener(type, () => { if (selectedProjectId) { brandDirtyFor = selectedProjectId; brandRev++; } });
    $('brief-form').addEventListener(type, () => { briefDirty = true; briefRev++; });
  });
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      if (currentTab === 'draft') { e.preventDefault(); saveDraft().catch(err => toast('Error simpan: ' + err.message)); }
      else if (currentTab === 'project') { e.preventDefault(); saveBrandContext().catch(err => toast('Error simpan: ' + err.message)); }
    }
    if (e.key === 'Escape') {
      if (TOUR.el) { tourClose(); return; }
      closeAllPopovers();
      if (!$('settings-modal').classList.contains('hidden')) $('settings-modal').classList.add('hidden');
    }
    if (TOUR.el) {
      if (e.key === 'ArrowRight') { e.preventDefault(); tourMove(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); tourMove(-1); }
    }
  });
  window.addEventListener('beforeunload', (e) => {
    if (isDirty() || brandDirtyFor || briefDirty) { e.preventDefault(); e.returnValue = ''; }
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && isDirty()) flushDraft().catch(() => {}); });
}

/* ---------- Init ---------- */
(async () => {
  wire();
  try {
    await loadState();
    loadDraftIntoEditor();
    renderChatList(); renderChatMessages();
    const params = new URLSearchParams(location.search);
    const tabParam = params.get('tab');
    if (tabParam && document.getElementById('tab-' + tabParam)) switchTab(tabParam);
    await loadHealth();
    refreshModelOptions($('engine-select').value);
    if (params.get('tour') === '1') setTimeout(() => startTour(currentTab), 600);
  } catch (e) {
    $('engine-status').innerHTML = `<div class="muted small">Gagal memuat server: ${esc(e.message)}</div>`;
  }
})();
