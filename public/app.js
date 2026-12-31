'use strict';
/* Coopy frontend. Vanilla JS, no dependencies. */

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (iso) => { try { return new Date(iso).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); } catch { return iso || ''; } };
const fmtTime = (iso) => { try { return new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }); } catch { return ''; } };

const PLATFORMS = ['Instagram', 'TikTok', 'Facebook', 'LinkedIn', 'X (Twitter)', 'Threads', 'Website / Landing Page', 'OOH / Billboard', 'Cetak', 'Google Ads', 'Meta Ads', 'YouTube / Shorts'];
const FORMAT_LABELS = { vo: 'Script VO', seo: 'Blog SEO/GEO', landing: 'Landing Page', ooh: 'OOH/Cetak', sosmed: 'Sosmed Organik', 'google-ads': 'Google Ads', 'meta-ads': 'Meta Ads', email: 'Email', bebas: 'Bebas', semua: 'Semua format' };
const GENERATOR_FORMATS = [
  { key: 'vo', title: 'Script Voice Over', desc: 'Hook 3 detik pertama, script enak diucapkan, estimasi durasi, CTA, plus 2 hook alternatif.' },
  { key: 'seo', title: 'Blog SEO/GEO', desc: 'Answer-first agar mudah dikutip AI, struktur heading, FAQ. Fakta tidak dikarang.' },
  { key: 'landing', title: 'Landing Page', desc: 'Hero, pain point, manfaat, bukti bila ada, penawaran, CTA akhir, plus 3 headline alternatif.' },
  { key: 'ooh', title: 'OOH / Cetak', desc: 'Headline 3 sampai 7 kata terbaca sekilas. 10 variasi plus 3 rekomendasi terkuat.' },
  { key: 'sosmed', title: 'Sosmed Organik', desc: 'Varian per platform: TikTok, IG, FB, LinkedIn, Threads/X sesuai nada masing masing.' },
  { key: 'google-ads', title: 'Google Ads', desc: '15 headline maksimal 30 karakter plus 4 deskripsi maksimal 90 karakter, hitungan disertakan.' },
  { key: 'meta-ads', title: 'Meta Ads', desc: '3 angle berbeda: primary text, headline, description, CTA. Sadar aturan iklan.' },
  { key: 'email', title: 'Email Marketing', desc: 'Subject, preheader, isi satu ide, satu CTA. Cocok untuk drip dan onboarding.' },
];
const ENGINE_LABELS = { opencode: 'OpenCode', claude: 'Claude Code', codex: 'Codex', agy: 'Antigravity', openrouter: 'OpenRouter', openai: 'OpenAI', anthropic: 'Anthropic', prompt: 'Prompt only', demo: 'Demo' };
const FALLBACK_NEEDS = {
  'ig-organic': { label: 'Instagram Organic', group: 'Organic (ORG)', format: 'sosmed' },
  'meta-ads': { label: 'Meta Ads', group: 'Paid Ads (ADS)', format: 'meta-ads' },
  'google-ads': { label: 'Google Ads', group: 'Paid Ads (ADS)', format: 'google-ads' },
  'vo-short': { label: 'Script VO Short Video', group: 'Video and VO', format: 'vo' },
  'landing': { label: 'Landing Page', group: 'Website', format: 'landing' },
  'seo-blog': { label: 'Blog SEO/GEO', group: 'Editorial', format: 'seo' },
  'ooh': { label: 'OOH / Billboard', group: 'Collateral and Print', format: 'ooh' },
  'custom': { label: 'Custom', group: 'Others', format: 'bebas' },
};

let S = { projects: [], briefs: [], drafts: [], research: [], slang: [], swipe: [], chats: [], aiRuns: [], settings: {}, defaultModels: {}, needs: FALLBACK_NEEDS };
let health = null;
let MODELS = null;
let selectedProjectId = localStorage.getItem('cs_project') || null;
let selectedDraftId = localStorage.getItem('cs_draft') || null;
let selectedChatId = localStorage.getItem('cs_chat') || null;
let activeBriefId = localStorage.getItem('cs_brief') || null;
let selectedGenFormat = 'sosmed';
let editingBriefId = null;
let compareVersionIdx = null;

const NEEDS = () => S.needs || FALLBACK_NEEDS;
const needLabel = (k) => (NEEDS()[k] || {}).label || k;
const needGroup = (k) => (NEEDS()[k] || {}).group || 'Others';
const needFormat = (k) => (NEEDS()[k] || {}).format || 'bebas';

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
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 3400);
}
// Bungkus aksi simpan/hapus: error jadi toast, tombol dikunci selama berjalan.
function safe(fn, btn) {
  return async (...args) => {
    if (btn && btn.disabled) return;
    if (btn) btn.disabled = true;
    try { return await fn(...args); }
    catch (e) { toast('Gagal: ' + e.message); }
    finally { if (btn) btn.disabled = false; }
  };
}
// Hanya http(s) yang boleh menjadi href (data berasal dari user atau web).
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

function persistSelection() {
  localStorage.setItem('cs_project', selectedProjectId || '');
  localStorage.setItem('cs_draft', selectedDraftId || '');
  localStorage.setItem('cs_chat', selectedChatId || '');
  localStorage.setItem('cs_brief', activeBriefId || '');
}

/* ---------- Editor state and autosave ---------- */
const AUTOSAVE_MS = 1200;
// ed = draft yang sedang ada di editor. rev naik tiap ada perubahan; saved = rev terakhir yang sudah tersimpan.
let ed = { id: null, projectId: null, updatedAt: null, rev: 0, saved: 0, dead: false };
let saveTimer;
let saveSeq = 0; // naik tiap simpan berhasil; dipakai untuk membuang state basi
let saveChain = Promise.resolve();
let brandDirtyFor = null; // projectId bila form brand context punya perubahan belum disimpan
let brandRev = 0;
let briefDirty = false;
let briefRev = 0;
let projectEpoch = 0; // naik tiap ganti proyek; hasil async lama diabaikan
const isDirty = () => !ed.dead && ed.rev > ed.saved;
const timeNow = () => new Date().toLocaleTimeString('id-ID');
function setSaveState(text) { $('d-save-state').textContent = text; }
function markDirty() {
  ed.rev++;
  setSaveState('Belum disimpan');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => flushDraft().catch(e => toast('Gagal menyimpan draft: ' + e.message)), AUTOSAVE_MS);
}
// Ambil isi editor saat ini lalu simpan berurutan (tidak saling mendahului).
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
        setSaveState(isDirty() ? 'Belum disimpan' : 'Tersimpan ' + timeNow());
        renderDraftList(); renderDashboard(); renderVersions();
      }
    } catch (e) {
      if (target === ed) setSaveState('Belum disimpan (gagal: ' + e.message + ')');
      throw e;
    }
  });
  saveChain = run.catch(() => {});
  return run;
}
// Simpan dulu sebelum editor diganti. false = user memilih tetap di draft ini.
async function leaveDraft() {
  for (let i = 0; i < 3 && isDirty(); i++) {
    try { await flushDraft(); }
    catch (e) {
      if (!confirm(`Draft belum bisa disimpan (${e.message}). Tetap pindah dan buang perubahan?`)) return false;
      ed.saved = ed.rev;
    }
  }
  return true;
}

/* ---------- Load state and health ---------- */
// Tidak pernah menimpa editor/form yang punya perubahan belum disimpan.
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
async function loadHealth() {
  try { health = await api('/api/health'); } catch { health = null; }
  renderEngineStatus(); updateStatusPill();
}
function engineReady(engine) {
  if (!health) return null;
  if (engine === 'prompt') return true;
  if (['opencode', 'claude', 'codex', 'agy'].includes(engine)) return !!health.engines?.[engine]?.found;
  if (engine === 'openrouter') return !!health.api?.hasOpenRouter;
  if (engine === 'openai') return !!health.api?.hasOpenAI;
  if (engine === 'anthropic') return !!health.api?.hasAnthropic;
  return null;
}
function updateStatusPill() {
  const engine = $('engine-select').value;
  const pill = $('status-pill');
  const ready = engineReady(engine);
  const label = ENGINE_LABELS[engine] || engine;
  if (engine === 'prompt') { pill.className = 'status-pill checking'; pill.textContent = 'Prompt mode'; pill.title = 'Prompt only, no live AI call'; return; }
  if (ready === null) { pill.className = 'status-pill checking'; pill.textContent = 'Checking'; return; }
  pill.className = 'status-pill ' + (ready ? 'online' : 'offline');
  pill.textContent = ready ? `${label} · Online` : `${label} · Offline`;
  pill.title = ready ? 'Engine ready. Click to refresh status.' : 'Engine not ready. Click for details in sidebar, or open Settings.';
}
function renderEngineStatus() {
  const el = $('engine-status');
  if (!health) { el.innerHTML = '<span class="e-no">Server tidak merespons.</span>'; return; }
  const line = (label, ok, detail) => `<div>${ok ? '<span class="e-ok">●</span>' : '<span class="e-no">●</span>'} <b>${esc(label)}</b> : ${esc(detail || (ok ? 'siap' : 'tidak ditemukan / key kosong'))}</div>`;
  const e = health.engines || {};
  el.innerHTML = [
    line('OpenCode', e.opencode?.found, e.opencode?.version || ''),
    line('Claude Code', e.claude?.found, e.claude?.version || ''),
    line('Codex', e.codex?.found, e.codex?.version || ''),
    line('Antigravity', e.agy?.found, e.agy?.version || ''),
    line('OpenRouter API', health.api?.hasOpenRouter, health.api?.hasOpenRouter ? 'key terisi' : 'key kosong'),
    line('OpenAI API', health.api?.hasOpenAI, health.api?.hasOpenAI ? 'key terisi' : 'key kosong'),
    line('Anthropic API', health.api?.hasAnthropic, health.api?.hasAnthropic ? 'key terisi' : 'key kosong'),
  ].join('');
}

/* ---------- Models dropdown ---------- */
async function loadModels() {
  if (MODELS) return MODELS;
  try {
    const r = await api('/api/models');
    MODELS = r.models || {};
  } catch { MODELS = {}; }
  return MODELS;
}
function populateModelSelect(engine, keepChoice = false) {
  const sel = $('model-select');
  const prev = keepChoice ? sel.value : '';
  sel.innerHTML = '';
  const def = document.createElement('option'); def.value = ''; def.textContent = 'Default'; sel.appendChild(def);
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
  el.innerHTML = S.projects.length ? '' : '<div class="muted" style="color:#b8a888;padding:6px">Belum ada proyek.</div>';
  S.projects.forEach(p => {
    const b = document.createElement('button');
    b.className = 'project-item' + (p.id === selectedProjectId ? ' active' : '');
    const isDemo = String(p.name || '').startsWith('DEMO');
    const displayName = String(p.name || '').replace(/^DEMO\s*·\s*/, '');
    b.innerHTML = `<div class="pname">${isDemo ? '<span class="demo-badge">DEMO</span>' : ''}${esc(displayName)}</div><div class="pclient">${esc(p.client || p.niche || 'tanpa klien')}</div>`;
    b.onclick = () => selectProject(p.id);
    el.appendChild(b);
  });
  const p = project();
  $('project-title').textContent = p ? p.name : 'Belum ada proyek';
  $('project-meta').textContent = p ? [p.client, p.niche, (p.platforms || []).join(' · ')].filter(Boolean).join(' - ') : 'Buat proyek baru dengan tombol +.';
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
  if ((brandDirtyFor || briefDirty) && !confirm('Form project atau brief belum disimpan. Buang perubahan itu?')) return false;
  brandDirtyFor = null;
  resetBriefForm();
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
    `<label><input type="checkbox" value="${esc(pl)}" ${(v.platforms || []).includes(pl) ? 'checked' : ''}> ${esc(pl)}</label>`).join('');
  $('trend-keyword').placeholder = v.niche ? `mis. ${v.niche}` : 'Kata kunci niche. Kosongkan untuk tren umum Indonesia';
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
  $('brief-saved').textContent = 'Tersimpan ' + timeNow();
  await loadState(); updateCountersAndLinter(); toast('Brand context tersimpan. Konteks ini dibaca AI untuk semua brief di proyek ini.');
}

/* ---------- Briefs per need ---------- */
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
function briefCard(b) {
  const div = document.createElement('div'); div.className = 'item';
  const statusClass = b.status === 'active' ? 'active-tag' : b.status === 'final' ? 'final-tag' : '';
  const isActive = b.id === activeBriefId;
  const bits = [];
  if (b.goal) bits.push(`Goal: ${b.goal}`);
  if (b.audienceSegment) bits.push(`Audience: ${b.audienceSegment}`);
  if (b.angle) bits.push(`Angle: ${b.angle}`);
  if (b.mustInclude) bits.push(`Must include: ${b.mustInclude}`);
  if (b.avoid) bits.push(`Avoid: ${b.avoid}`);
  if (b.cta) bits.push(`CTA: ${b.cta}`);
  div.innerHTML = `<div class="item-head">
      <div><span class="tag">${esc(needLabel(b.need))}</span>${b.channel ? `<span class="tag">${esc(b.channel)}</span>` : ''}<span class="tag ${statusClass}">${esc(b.status || 'active')}</span>${b.period ? `<span class="tag">${esc(b.period)}</span>` : ''}${isActive ? '<span class="tag active-tag">ACTIVE FOR AI</span>' : ''}</div>
      <span class="item-meta" style="margin:0">${fmtDate(b.updatedAt)}</span>
    </div>
    <div class="item-title" style="margin-top:8px">${esc(b.title)}</div>
    ${bits.length ? `<div class="item-body">${esc(bits.join('\n'))}</div>` : ''}
    <div class="item-actions">
      <button class="btn small ${isActive ? '' : 'primary'}" data-action="set-active-brief" data-id="${esc(b.id)}" ${isActive ? 'disabled' : ''}>${isActive ? 'Active brief' : 'Set active'}</button>
      <button class="btn small" data-action="edit-brief" data-id="${esc(b.id)}">Edit</button>
      <button class="btn small" data-action="brief-to-generator" data-id="${esc(b.id)}">Use in Generator</button>
      <button class="btn small danger-ghost" data-action="del-brief" data-id="${esc(b.id)}">Delete</button>
    </div>`;
  return div;
}
function renderBriefs() {
  const el = $('brief-list');
  const items = projectBriefs();
  el.innerHTML = '';
  if (!items.length) { el.innerHTML = '<p class="muted">Belum ada brief. Buat brief pertama untuk satu kebutuhan spesifik, misalnya Instagram organic.</p>'; return; }
  const order = [];
  items.forEach(b => { const g = needGroup(b.need); if (!order.includes(g)) order.push(g); });
  order.forEach(g => {
    const h = document.createElement('div'); h.className = 'group-title'; h.textContent = g; el.appendChild(h);
    items.filter(b => needGroup(b.need) === g).forEach(b => el.appendChild(briefCard(b)));
  });
}
function populateBriefSelects() {
  const briefs = projectBriefs();
  // Pilihan user dipertahankan selama konteksnya (key) sama.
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
  fill($('d-brief'), 'Tidak ada brief spesifik', d ? d.briefId : '', `${selectedProjectId}:${ed.id || ''}`);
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
function resetBriefForm() {
  editingBriefId = null;
  briefDirty = false;
  ['b-channel', 'b-title', 'b-goal', 'b-audience', 'b-angle', 'b-must', 'b-avoid', 'b-cta', 'b-period', 'b-deadline'].forEach(i => { $(i).value = ''; });
  $('b-status').value = 'active';
  $('btn-save-need-brief').textContent = 'Save brief';
  $('btn-cancel-brief-edit').classList.add('hidden');
  $('brief-form-note').textContent = '';
}
async function saveBriefForm(e) {
  e.preventDefault();
  if (!project()) return toast('Pilih proyek dulu.');
  const data = collectBriefForm();
  if (!data.title.trim()) { toast('Judul brief wajib diisi. Pakai Auto title bila perlu.'); return; }
  const rev = briefRev, epoch = projectEpoch, id = editingBriefId;
  const btn = $('btn-save-need-brief');
  await safe(async () => {
    let createdId = null;
    if (id) await put('/api/briefs/' + id, data);
    else createdId = (await post('/api/briefs', data)).brief.id;
    const same = epoch === projectEpoch;
    if (same && createdId && data.status === 'active') { activeBriefId = createdId; $('gen-brief-select').dataset.key = ''; }
    if (same && rev === briefRev && editingBriefId === id) {
      resetBriefForm();
      $('brief-form-note').textContent = (id ? 'Brief diperbarui ' : 'Brief tersimpan ') + timeNow();
    } else if (same && createdId && !editingBriefId) {
      editingBriefId = createdId; // ketikan lanjutan memperbarui brief ini, bukan membuat duplikat
    }
    toast(id ? 'Brief diperbarui.' : 'Brief baru tersimpan untuk kebutuhan ini.');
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
  const channelWord = ($('b-channel').value || need.label || '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').split(/\s+/)[0] || 'KOPI';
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

/* ---------- AI calls ---------- */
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
    // Tetap sediakan prompt untuk copy-paste manual.
    let prompt = e.data && e.data.prompt;
    if (!prompt) prompt = await post('/api/ai/prompt', args).then(r => r.prompt).catch(() => '');
    return { engine, model, output: '', error: e.message, prompt: prompt || '' };
  }
}
// origin = draft/proyek asal hasil AI; hasil tidak boleh masuk ke tempat lain.
function showAIOutput(container, result, origin, { format = 'bebas', briefId = null, canApplyToEditor = false } = {}) {
  container.classList.remove('hidden');
  container.innerHTML = '';
  const head = document.createElement('div'); head.className = 'ai-head';
  const title = document.createElement('b');
  const secs = result.ms ? ` · ${(result.ms / 1000).toFixed(1)} dtk` : '';
  title.textContent = result.promptOnly ? 'Prompt siap copy-paste:' : result.error ? 'AI gagal atau belum siap:' : `Hasil ${ENGINE_LABELS[result.engine] || result.engine}${result.usedModel ? ' (' + result.usedModel + ')' : ''}${secs}`;
  if (canApplyToEditor && origin.title) title.textContent += ` · untuk draft "${origin.title}"`;
  head.appendChild(title);
  const actions = document.createElement('span'); actions.className = 'rowgap'; actions.style.marginTop = '0';
  const mkBtn = (label, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn small ' + (cls || ''); b.textContent = label; b.onclick = safe(fn, b); actions.appendChild(b); return b; };
  const textToCopy = result.error || result.promptOnly ? (result.prompt || '') : result.output;
  if (textToCopy) mkBtn(result.error || result.promptOnly ? 'Salin prompt' : 'Salin hasil', '', async () => { toast(await copyText(textToCopy) ? 'Tersalin.' : 'Gagal menyalin.'); });
  if (!result.error && !result.promptOnly && result.output) {
    if (canApplyToEditor) mkBtn('Apply to editor', 'primary', async () => {
      const sameDraft = origin.ed === ed || (origin.ed.id && origin.ed.id === ed.id);
      if (origin.projectId !== selectedProjectId || !sameDraft) return toast('Hasil ini milik draft lain. Buka draft asalnya dulu, atau pakai Save as draft.');
      if (await applyText(result.output, 'Otomatis sebelum menerapkan hasil AI', 'pre-ai-apply')) toast('Diterapkan ke editor. Isi sebelumnya disimpan sebagai versi.');
    });
    mkBtn('Save as draft', 'primary', async () => {
      if (!origin.projectId || origin.projectId !== selectedProjectId) return toast('Hasil ini milik proyek lain. Buka proyek asalnya dulu.');
      const ok = await createAndOpenDraft({ projectId: origin.projectId, briefId: briefById(briefId) ? briefId : null, format: format || 'bebas', title: `${FORMAT_LABELS[format] || format || 'AI'} - ${fmtDate(new Date().toISOString())}`, content: result.output });
      if (ok) toast('Draft baru tersimpan dan dibuka di editor.');
    });
    mkBtn('Download .txt', '', () => downloadFile('hasil-ai.txt', result.output, 'text/plain'));
  }
  head.appendChild(actions);
  container.appendChild(head);
  container.classList.toggle('ai-error', !!result.error);
  const pre = document.createElement('pre');
  pre.textContent = result.error ? result.error + (result.prompt ? '\n\nPrompt yang dikirim:\n' + result.prompt : '') : (result.promptOnly ? result.prompt : result.output);
  container.appendChild(pre);
  if (!result.error && !result.promptOnly) loadState().catch(() => {});
}
// Ganti isi editor; isi sekarang disimpan sebagai versi dulu.
async function applyText(text, note, source) {
  const target = ed;
  const current = $('d-content').value;
  if (current.trim() && current !== text) {
    await flushDraft({ note, source });
    if (ed !== target) { toast('Draft sudah berganti, hasil tidak diterapkan.'); return false; }
    if ($('d-content').value !== current) { toast('Editor berubah saat menyimpan versi. Coba lagi.'); return false; }
  }
  $('d-content').value = text;
  updateCountersAndLinter();
  markDirty();
  return true;
}
async function runAIToOutput(btn, containerId, args, opts) {
  const orig = btn.textContent; btn.disabled = true; btn.textContent = 'AI is working… bisa 1-3 menit';
  const container = $(containerId);
  const epoch = projectEpoch;
  const d = S.drafts.find(x => x.id === ed.id);
  const origin = { projectId: selectedProjectId, ed, title: d ? $('d-title').value || d.title : '' };
  container.classList.remove('hidden', 'ai-error');
  container.innerHTML = '<p class="muted">Memanggil ' + esc($('engine-select').value) + '. Jangan tutup tab ini.</p>';
  try {
    const result = await callAI(args);
    if (epoch !== projectEpoch) return toast('Hasil AI dari proyek sebelumnya tidak ditampilkan. Cek History.');
    showAIOutput(container, result, origin, opts);
  } catch (e) {
    if (epoch === projectEpoch) container.innerHTML = `<p class="muted">Gagal menghubungi server: ${esc(e.message)}</p>`;
  } finally { btn.disabled = false; btn.textContent = orig; }
}

/* ---------- Chat ---------- */
function renderChatList() {
  const el = $('chat-list');
  const items = S.chats.filter(c => c.projectId === selectedProjectId).slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  el.innerHTML = '';
  if (!items.length) { el.innerHTML = '<p class="muted">Belum ada chat untuk proyek ini.</p>'; return; }
  items.forEach(c => {
    const b = document.createElement('button');
    b.className = 'chat-item' + (c.id === selectedChatId ? ' active' : '');
    b.innerHTML = `<div class="ct">${esc(c.title)}</div><div class="cm">${(c.messages || []).length} pesan · ${fmtDate(c.updatedAt)}${c.briefId ? ' · ' + esc((briefById(c.briefId) || {}).title || '') : ''}</div>`;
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
// Ketikan yang belum dikirim disimpan per chat.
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
  $('chat-title').textContent = c ? c.title : 'Select or start a chat';
  if (!c) { box.innerHTML = '<p class="muted">Belum ada chat. Klik New chat untuk mulai.</p>'; return; }
  if (!c.messages.length) { box.innerHTML = '<p class="muted">Chat masih kosong. Tulis pesan pertama di bawah.</p>'; return; }
  box.innerHTML = '';
  c.messages.forEach((m, idx) => {
    const div = document.createElement('div');
    div.className = 'msg ' + (m.role === 'user' ? 'user' : 'assistant');
    const text = document.createElement('div'); text.textContent = m.content;
    div.appendChild(text);
    const meta = document.createElement('div'); meta.className = 'msg-meta';
    meta.textContent = m.role === 'user' ? `You · ${fmtTime(m.ts)}` : `${ENGINE_LABELS[m.engine] || m.engine || 'AI'} · ${fmtTime(m.ts)}`;
    div.appendChild(meta);
    if (m.role === 'assistant') {
      const acts = document.createElement('div'); acts.className = 'msg-actions';
      const bCopy = document.createElement('button'); bCopy.type = 'button'; bCopy.className = 'btn small'; bCopy.textContent = 'Copy';
      bCopy.onclick = async () => toast(await copyText(m.content) ? 'Tersalin.' : 'Gagal menyalin.');
      const bSave = document.createElement('button'); bSave.type = 'button'; bSave.className = 'btn small primary'; bSave.textContent = 'Save as draft';
      bSave.onclick = safe(async () => {
        if (c.projectId !== selectedProjectId) return toast('Chat ini milik proyek lain.');
        const br = briefById(c.briefId || $('chat-brief-select').value);
        const ok = await createAndOpenDraft({ projectId: c.projectId, briefId: br ? br.id : null, format: br ? needFormat(br.need) : 'bebas', title: `Chat ${fmtDate(m.ts)}`, content: m.content });
        if (ok) toast('Jawaban chat tersimpan sebagai draft.');
      }, bSave);
      acts.appendChild(bCopy); acts.appendChild(bSave);
      div.appendChild(acts);
    }
    box.appendChild(div);
    void idx;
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
  toast('Chat baru dibuat.');
}
let chatSending = false;
async function sendChat() {
  if (chatSending) return;
  const c = chat();
  if (!c) return toast('Buat chat baru dulu.');
  const raw = $('chat-input').value;
  const text = raw.trim();
  if (!text) return toast('Tulis pesan dulu.');
  const engine = $('engine-select').value;
  const state = $('chat-state');
  if (engine === 'prompt') { state.textContent = 'Chat butuh mesin AI sungguhan, bukan Prompt only.'; return; }
  const briefId = $('chat-brief-select').value || null;
  const btn = $('btn-send-chat');
  chatSending = true; btn.disabled = true; state.textContent = 'AI is typing…';
  try {
    await post('/api/chat/send', { chatId: c.id, content: text, engine, model: $('model-select').value || '', briefId });
    // Kosongkan hanya bila ketikan masih sama dengan yang dikirim.
    if (selectedChatId === c.id) { if ($('chat-input').value === raw) $('chat-input').value = ''; state.textContent = ''; }
    else { if (chatStash[c.id] === raw) delete chatStash[c.id]; toast(`Balasan masuk di chat "${c.title}".`); }
    if (briefId !== (c.briefId || null)) await put('/api/chats/' + c.id, { briefId });
    await loadState();
  } catch (e) {
    if (selectedChatId === c.id) state.textContent = 'Error: ' + e.message;
    toast('AI gagal: ' + e.message.slice(0, 200));
  } finally { chatSending = false; btn.disabled = false; }
}

/* ---------- Drafts ---------- */
function renderDraftList() {
  const el = $('draft-list');
  const items = S.drafts.filter(d => d.projectId === selectedProjectId).slice().reverse();
  el.innerHTML = items.length ? '' : '<p class="muted">Belum ada draft.</p>';
  items.forEach(d => {
    const b = document.createElement('button');
    b.className = 'draft-item' + (d.id === selectedDraftId ? ' active' : '');
    const br = d.briefId ? briefById(d.briefId) : null;
    b.innerHTML = `<div class="dt">${esc(d.title)}</div><div class="dm">${esc(FORMAT_LABELS[d.format] || d.format)}${br ? ' · ' + esc(br.title) : ''} · ${fmtDate(d.updatedAt)}</div>`;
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
  setSaveState(d ? 'Tersimpan' : 'Belum ada draft terpilih.');
  $('d-brief').dataset.key = '';
  populateBriefSelects();
  compareVersionIdx = null; $('version-compare').classList.add('hidden');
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
async function newDraft() {
  if (!project()) return toast('Pilih proyek dulu.');
  const format = $('new-draft-format').value;
  const ok = await createAndOpenDraft({ projectId: project().id, briefId: activeBriefId || null, format, title: `${FORMAT_LABELS[format] || format} - ${fmtDate(new Date().toISOString())}`, content: '' });
  if (ok) $('d-content').focus();
}
async function saveDraft(pushVersion = null) {
  if (!ed.id && !$('d-content').value.trim() && !$('d-title').value.trim()) return toast('Buat atau pilih draft dulu.');
  await flushDraft(pushVersion);
  if (pushVersion) toast('Versi tersimpan.');
}
function renderVersions() {
  const el = $('version-list'); const d = draft();
  if (!d || !d.versions.length) { el.textContent = 'Belum ada versi tersimpan. Gunakan Save version sebelum menulis ulang besar besaran.'; return; }
  el.innerHTML = '';
  d.versions.slice().reverse().forEach((v, ri) => {
    const idx = d.versions.length - 1 - ri;
    const div = document.createElement('div'); div.className = 'item';
    div.innerHTML = `<div class="item-head"><div><span class="tag">v${idx + 1}</span> <b>${esc(v.note || 'Versi manual')}</b></div>
      <span class="rowgap" style="margin:0">
        <button class="btn small" data-action="compare-version" data-idx="${idx}">Compare</button>
        <button class="btn small" data-action="apply-version" data-idx="${idx}">Apply</button>
      </span></div>
      <div class="item-meta">${fmtDate(v.ts)} · ${esc(v.source || '')}</div>
      <div class="item-body">${esc((v.content || '').slice(0, 600))}${(v.content || '').length > 600 ? '…' : ''}</div>`;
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

/* ---------- Counters, VO, linter ---------- */
const wordCount = (t) => (String(t).match(/\S+/g) || []).length;
function updateCountersAndLinter() {
  const text = $('d-content').value;
  const words = wordCount(text);
  const sentences = text.split(/[.!?]+/).filter(s => s.trim()).length;
  $('d-counters').textContent = `${words} kata · ${text.length} karakter · ${sentences} kalimat`;
  const wpm = Number($('vo-wpm').value || 145);
  if (words) {
    const sec = Math.round(words / wpm * 60);
    $('vo-duration').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} (±)`;
  } else $('vo-duration').textContent = '0:00';
  runLinter(text);
}
function runLinter(text) {
  const el = $('linter-result');
  if (!text.trim()) { el.innerHTML = 'Mulai mengetik untuk melihat hasil linter.'; return; }
  const issues = [];
  const tells = [
    [/\bdelve\b/gi, 'delve, AI tell EN'], [/\btapestry\b/gi, 'tapestry, AI tell EN'],
    [/\b(moreover|furthermore)\b/gi, 'moreover/furthermore klise'], [/\bunlock\b/gi, 'unlock klise'],
    [/\belevate\b/gi, 'elevate klise'], [/\bseamless(?:ly)?\b/gi, 'seamless klise'],
    [/\bgame[- ]changer\b/gi, 'game-changer klise'], [/take (?:it|your [^.\n]{0,25}) to the next level/gi, 'next level klise'],
    [/it'?s important to note/gi, 'it is important to note'], [/in today'?s (?:digital|fast-paced)/gi, 'in today digital'],
    [/\bnot (?:just|only)\b[^.\n]{0,60}\bbut\b/gi, 'pola not just but khas AI'],
    [/di era digital/gi, 'di era digital klise'], [/dalam dunia yang (?:serba|semakin)/gi, 'dalam dunia yang serba'],
    [/tidak hanya\b[^.\n]{0,60}\btetapi juga\b/gi, 'pola tidak hanya tetapi juga'],
    [/bukan (?:sekadar|hanya)\b[^.\n]{0,60}(?:melainkan|tapi juga)/gi, 'pola bukan sekadar melainkan'],
    [/penting untuk dicatat/gi, 'penting untuk dicatat'], [/tak bisa dipungkiri/gi, 'tak bisa dipungkiri'],
    [/mari kita (?:bedah|selami|jelajahi)/gi, 'mari kita bedah/selami'], [/di tengah (?:maraknya|gempuran)/gi, 'di tengah maraknya'],
  ];
  for (const [re, label] of tells) {
    const ms = [...text.matchAll(re)];
    if (ms.length) {
      const m = ms[0]; const ctx = text.slice(Math.max(0, m.index - 28), m.index + m[0].length + 28).replace(/\n/g, ' ');
      issues.push(`<span class="warn">AI-tell</span> ${esc(label)} ×${ms.length} - "...${esc(ctx)}..."`);
    }
  }
  const p = project();
  if (p && p.avoidWords) {
    p.avoidWords.split(',').map(s => s.trim()).filter(Boolean).forEach(w => {
      const rx = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      const ms = [...text.matchAll(rx)];
      if (ms.length) issues.push(`<span class="bad">Kata terlarang brand</span> "${esc(w)}" ×${ms.length}`);
    });
  }
  const br = briefById($('d-brief').value);
  if (br && br.avoid) {
    br.avoid.split(/[,\n]/).map(s => s.trim()).filter(Boolean).forEach(w => {
      if (w.length < 3) return;
      const rx = new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      const ms = [...text.matchAll(rx)];
      if (ms.length) issues.push(`<span class="bad">Kata terlarang brief ini</span> "${esc(w)}" ×${ms.length}`);
    });
  }
  const stop = new Set('yang dan di ke dari untuk dengan adalah ini itu tidak akan pada juga saya kamu kami kita mereka dia ada dapat lebih sangat para the a an and or of to in is are be you your with for on that it this as at by from'.split(' '));
  const freq = {};
  (text.toLowerCase().match(/[a-zà-ÿ']{4,}/g) || []).forEach(w => { if (!stop.has(w)) freq[w] = (freq[w] || 0) + 1; });
  const repeated = Object.entries(freq).filter(([, n]) => n >= 4).sort((a, b) => b[1] - a[1]).slice(0, 4);
  repeated.forEach(([w, n]) => issues.push(`<span class="warn">Kata berulang</span> "${esc(w)}" ×${n}. Variasikan diksinya.`));
  const sents = text.split(/[.!?]+/).map(s => s.trim()).filter(Boolean);
  if (sents.length) {
    const lens = sents.map(s => wordCount(s));
    const avg = lens.reduce((a, b) => a + b, 0) / lens.length;
    const longest = Math.max(...lens);
    if (avg > 24) issues.push(`<span class="warn">Kalimat panjang</span> rata-rata ${avg.toFixed(0)} kata per kalimat. Pecah sebagian.`);
    if (longest > 42) issues.push(`<span class="warn">Kalimat terpanjang</span> ${longest} kata. Pertimbangkan dipecah, terutama untuk VO.`);
  }
  const excl = (text.match(/!/g) || []).length;
  if (excl > 2) issues.push(`<span class="warn">Tanda seru</span> ×${excl}. Lebih dari 2 terasa berlebihan untuk iklan.`);
  const fmt = $('d-format').value;
  const lines = text.split('\n').map(s => s.trim()).filter(Boolean);
  if (fmt === 'ooh') {
    const over = lines.filter(l => wordCount(l) > 7);
    if (over.length) issues.push(`<span class="warn">OOH</span> ${over.length} baris lebih dari 7 kata: ` + over.slice(0, 3).map(l => `"${esc(l.slice(0, 50))}"`).join(' · '));
  }
  if (fmt === 'google-ads') issues.push(googleAdsCounter(lines));
  el.innerHTML = issues.length ? issues.join('<br>') : '<span class="good">Bersih. Tidak ada AI-tell, kata terlarang, atau masalah format yang terdeteksi linter lokal.</span>';
}
// Batas per baris: 30 (headline); 90 bila di bawah judul bagian "Deskripsi".
function googleAdsCounter(lines) {
  let limit = 30;
  const rows = [];
  let over = 0;
  lines.forEach(line => {
    const head = line.match(/^[#*\s]*(headlines?|judul|deskripsi|descriptions?)\b[^:]{0,30}:?\**$/i);
    if (head) { limit = /^d/i.test(head[1]) ? 90 : 30; return; }
    const t = line.replace(/^(?:[-*•]\s+|\d+[.)]\s+)/, '').replace(/\s*\(\d+(?:\s*(?:karakter|char\w*))?\)$/i, '');
    const bad = t.length > limit;
    if (bad) over++;
    rows.push(`<div><span class="${bad ? 'bad' : 'good'}">${t.length}/${limit}</span> ${esc(t.slice(0, 100))}</div>`);
  });
  if (!rows.length) return '<span class="good">Google Ads</span> belum ada baris.';
  return `<span class="${over ? 'bad' : 'good'}">Google Ads</span> ${over ? over + ' baris melebihi batas.' : 'semua baris dalam batas.'} Headline 30, deskripsi 90 (di bawah judul "Deskripsi").<div class="ads-count">${rows.join('')}</div>`;
}

/* ---------- Research ---------- */
function renderResearch() {
  const el = $('research-list');
  const items = S.research.filter(r => r.projectId === selectedProjectId).slice().reverse();
  el.innerHTML = items.length ? '' : '<p class="muted">Belum ada catatan riset untuk proyek ini.</p>';
  items.forEach(r => {
    const div = document.createElement('div'); div.className = 'item';
    div.innerHTML = `<div class="item-head"><div><span class="tag">${esc(r.kind)}</span><span class="item-title">${esc(r.title)}</span></div>
      <button class="btn small danger-ghost" data-action="del-research" data-id="${esc(r.id)}">Delete</button></div>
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
  await loadState(); toast('Catatan riset tersimpan.');
}
async function fetchTrends() {
  if (!project()) return toast('Pilih proyek dulu.');
  const btn = $('btn-fetch-trends'); btn.disabled = true; btn.textContent = 'Fetching trends…';
  const out = $('trend-result'); out.innerHTML = '<p class="muted">Menghubungi Google Trends dan pencarian web…</p>';
  const epoch = projectEpoch;
  try {
    const r = await post('/api/trends', { keyword: $('trend-keyword').value.trim() || project().niche || '', projectId: project().id });
    let html = '';
    if (r.googleTrends && r.googleTrends.length) {
      html += '<h4 style="margin:2px 0 10px">Google Trends Indonesia, hari ini</h4><div class="trend-grid">' +
        r.googleTrends.map(t => `<div class="trend-cell"><div class="tt">${esc(t.title)}</div><div class="tm">${esc(t.traffic || '')}${t.desc ? ' · ' + esc(t.desc.replace(/<[^>]+>/g, '').slice(0, 90)) : ''}</div></div>`).join('') + '</div>';
    }
    (r.searches || []).forEach(s => {
      if (!s.results.length) return;
      html += `<div class="search-block"><h4>Hasil: ${esc(s.query)}</h4>` + s.results.map(x =>
        `<div class="search-item">${safeUrl(x.url) ? `<a href="${esc(safeUrl(x.url))}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a>` : esc(x.title)}<div class="snip">${esc(x.snippet)}</div></div>`).join('') + '</div>';
    });
    if (r.errors && r.errors.length) html += '<p class="muted">Catatan: ' + r.errors.map(esc).join(' · ') + '</p>';
    if (!html) html = '<p class="muted">Tidak ada hasil. Coba lagi atau pakai kata kunci lain.</p>';
    if (r.savedResearchId) html += '<p class="muted">Ringkasan tren otomatis tersimpan sebagai catatan riset proyek ini.</p>';
    if (epoch === projectEpoch) out.innerHTML = html;
    await loadState();
  } catch (e) { if (epoch === projectEpoch) out.innerHTML = `<p class="muted">Gagal: ${esc(e.message)}</p>`; }
  finally { btn.disabled = false; btn.textContent = 'Fetch trends'; }
}
async function fetchUrl() {
  if (!project()) return toast('Pilih proyek dulu.');
  const url = $('fetch-url').value.trim(); if (!url) return toast('Tempel URL dulu.');
  const out = $('fetch-result'); const btn = $('btn-fetch-url'); const epoch = projectEpoch;
  btn.disabled = true; out.textContent = 'Mengambil halaman…';
  try {
    const r = await post('/api/fetch-url', { url, projectId: project().id });
    if (epoch === projectEpoch) out.textContent = `Tersimpan: "${r.title || url}" (${(r.text || '').length} karakter teks).`;
    await loadState(); toast('Sumber tersimpan ke riset proyek.');
  } catch (e) {
    if (epoch === projectEpoch) out.textContent = 'Gagal: ' + e.message + '. Sebagian situs memblokir pengambilan otomatis. Tempel teksnya manual ke catatan riset.';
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
  slangEl.innerHTML = S.slang.length ? '' : '<p class="muted">Belum ada istilah.</p>';
  S.slang.slice().reverse().forEach(s => {
    const expired = s.expiresAt && s.expiresAt < today;
    const div = document.createElement('div'); div.className = 'item';
    div.innerHTML = `<div class="item-head"><div><span class="item-title">"${esc(s.term)}"</span> ${s.platform ? `<span class="tag">${esc(s.platform)}</span>` : ''} ${expired ? '<span class="tag expired">kedaluwarsa, tidak dipakai AI</span>' : s.expiresAt ? `<span class="tag">s/d ${esc(s.expiresAt)}</span>` : ''}</div>
      <button class="btn small danger-ghost" data-action="del-slang" data-id="${esc(s.id)}">Delete</button></div>
      <div class="item-body">${esc(s.meaning)}${s.exampleGood ? '\nBenar: ' + esc(s.exampleGood) : ''}${s.exampleBad ? '\nHindari: ' + esc(s.exampleBad) : ''}</div>`;
    slangEl.appendChild(div);
  });
  const swEl = $('swipe-list');
  swEl.innerHTML = S.swipe.length ? '' : '<p class="muted">Belum ada swipe file.</p>';
  S.swipe.slice().reverse().forEach(s => {
    const div = document.createElement('div'); div.className = 'item';
    div.innerHTML = `<div class="item-head"><div><span class="tag">${esc(FORMAT_LABELS[s.format] || s.format)}</span><span class="item-title">${esc(s.text.slice(0, 80))}</span></div>
      <button class="btn small danger-ghost" data-action="del-swipe" data-id="${esc(s.id)}">Delete</button></div>
      <div class="item-body">${esc(s.text)}</div>
      ${s.whyItWorks ? `<div class="item-meta">Kenapa bagus: ${esc(s.whyItWorks)}</div>` : ''}
      ${s.metric ? `<div class="item-meta">Bukti: ${esc(s.metric)}</div>` : ''}`;
    swEl.appendChild(div);
  });
}

/* ---------- History and logs ---------- */
function renderHistory() {
  const el = $('run-list');
  const runs = S.aiRuns.slice().reverse();
  el.innerHTML = runs.length ? '' : '<p class="muted">Belum ada panggilan AI. Hasil dari Draft, Generator, dan Chat akan muncul di sini.</p>';
  runs.forEach(r => {
    const d = document.createElement('details'); d.className = 'run-item';
    const br = r.briefId ? briefById(r.briefId) : null;
    d.innerHTML = `<summary>${esc(ENGINE_LABELS[r.engine] || r.engine)} · ${esc(FORMAT_LABELS[r.format] || r.task || 'AI')}${br ? ' · ' + esc(br.title) : ''} · ${fmtDate(r.ts)}${r.ms ? ' · ' + (r.ms / 1000).toFixed(1) + ' dtk' : ''}</summary>
      <pre>${esc(r.output || '(tanpa output)')}</pre>
      <div class="rowgap"><button class="btn small" data-action="copy-run" data-id="${esc(r.id)}">Copy result</button>
      <button class="btn small" data-action="save-run-draft" data-id="${esc(r.id)}">Save as draft</button></div>`;
    el.appendChild(d);
  });
}
async function loadLogs() {
  try {
    const r = await api('/api/logs?lines=250');
    $('log-viewer').textContent = r.lines && r.lines.length ? r.lines.join('\n') : 'Log masih kosong.';
    $('log-file-label').textContent = r.file ? 'File: data/logs/' + r.file : 'Belum ada file log.';
    const v = $('log-viewer'); v.scrollTop = v.scrollHeight;
  } catch (e) {
    $('log-viewer').textContent = 'Gagal memuat log: ' + e.message;
  }
}

/* ---------- Settings ---------- */
const MODEL_ENGINES = [['opencode', 'OpenCode'], ['claude', 'Claude Code'], ['codex', 'Codex'], ['agy', 'Antigravity'], ['openrouter', 'OpenRouter API'], ['openai', 'OpenAI API'], ['anthropic', 'Anthropic API']];
async function ensureSettingsModelSelects() {
  await loadModels();
  const wrap = $('set-models');
  MODEL_ENGINES.forEach(([key, label]) => {
    let sel = $('set-model-' + key);
    if (!sel) {
      const l = document.createElement('label'); l.textContent = label;
      sel = document.createElement('select'); sel.id = 'set-model-' + key;
      l.appendChild(sel); wrap.appendChild(l);
    }
    const current = sel.value || (S.settings.models || {})[key] || '';
    sel.innerHTML = '';
    const o0 = document.createElement('option'); o0.value = ''; o0.textContent = 'Default'; sel.appendChild(o0);
    const list = (MODELS && MODELS[key]) || [];
    const all = [...list];
    if (current && !all.includes(current)) all.unshift(current);
    all.forEach(m => { const o = document.createElement('option'); o.value = m; o.textContent = m; sel.appendChild(o); });
    if (current) sel.value = current;
  });
  const ph = { openrouter: S.settings.hasOpenRouter ? 'tersimpan, kosongkan bila tidak berubah' : 'sk-or-…', openai: S.settings.hasOpenAI ? 'tersimpan, kosongkan bila tidak berubah' : 'sk-…', anthropic: S.settings.hasAnthropic ? 'tersimpan, kosongkan bila tidak berubah' : 'sk-ant-…' };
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
  $('settings-saved').textContent = 'Tersimpan ' + new Date().toLocaleTimeString('id-ID');
  await loadState(); await loadHealth(); await ensureSettingsModelSelects();
  toast('Pengaturan tersimpan di server lokal.');
}
async function importKeys() {
  const out = $('import-result'); out.textContent = 'Mencari kredensial lokal…';
  try {
    const r = await post('/api/settings/import-local', {});
    if (r.imported && r.imported.length) out.textContent = 'Terimport: ' + r.imported.join(', ') + '.';
    else out.textContent = 'Tidak ada key API baru ditemukan di mesin ini. Login CLI tetap bisa dipakai lewat mesin CLI.';
    await loadState(); await loadHealth(); await ensureSettingsModelSelects();
  } catch (e) { out.textContent = 'Gagal: ' + e.message; }
}

/* ---------- Page navigation ---------- */
const PAGE_LABELS = { dashboard: 'Dashboard', project: 'Project', briefs: 'Briefs', chat: 'AI Chat', draft: 'Draft Studio', generator: 'Generator', research: 'Research', knowledge: 'Knowledge', methodology: 'Methodology', history: 'History & Logs' };
function switchTab(name) {
  document.querySelectorAll('.nav-item').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
  document.querySelectorAll('.tabpage').forEach(p => p.classList.toggle('active', p.id === 'tab-' + name));
  const crumb = $('crumb-page'); if (crumb) crumb.textContent = PAGE_LABELS[name] || name;
  if (name === 'history') loadLogs();
  if (name === 'chat') { renderChatList(); renderChatMessages(); }
  if (name === 'dashboard') renderDashboard();
  window.scrollTo({ top: 0 });
}
document.querySelectorAll('.nav-item').forEach(t => t.onclick = () => switchTab(t.dataset.tab));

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
    $('dash-stats').innerHTML = '<div class="stat-card"><div class="stat-label">Projects</div><div class="stat-value">0</div><div class="stat-sub">Buat proyek pertama dari sidebar.</div></div>';
    $('dash-needs').innerHTML = '<p class="muted">Belum ada proyek.</p>';
    $('dash-active-brief').innerHTML = '<p class="muted">Belum ada proyek yang dipilih.</p>';
    $('dash-recent-drafts').innerHTML = '<p class="muted">Belum ada draft.</p>';
    $('dash-recent-runs').innerHTML = '<p class="muted">Belum ada panggilan AI.</p>';
    return;
  }
  const ab = activeBrief();
  $('dash-stats').innerHTML = [
    ['Briefs', briefs.length, ab ? `Aktif: ${ab.title}` : 'Belum ada brief aktif'],
    ['Drafts', drafts.length, 'Total draft pada proyek ini'],
    ['Research notes', research.length, 'Catatan, tren, dan suara audiens'],
    ['AI chats', chats.length, `${runs.length} panggilan AI tercatat`],
  ].map(([label, val, sub]) => `<div class="stat-card"><div class="stat-label">${esc(label)}</div><div class="stat-value">${val}</div><div class="stat-sub">${esc(sub)}</div></div>`).join('');
  const groups = {};
  Object.values(NEEDS()).forEach(n => { groups[n.group] = 0; });
  briefs.forEach(b => { const g = needGroup(b.need); groups[g] = (groups[g] || 0) + 1; });
  $('dash-needs').innerHTML = Object.entries(groups).map(([g, n]) =>
    `<button type="button" class="need-row" data-action="dash-goto-briefs"><span><span class="need-name">${esc(g)}</span><div class="need-sub">${n ? n + ' brief dibuat' : 'Belum ada brief'}</div></span><span class="need-count">${n}</span></button>`).join('');
  $('dash-active-brief').innerHTML = ab
    ? `<div class="item-title">${esc(ab.title)}</div><div class="item-meta" style="margin-top:8px"><span class="tag">${esc(needLabel(ab.need))}</span>${ab.channel ? `<span class="tag">${esc(ab.channel)}</span>` : ''}<span class="tag">${esc(ab.status || 'active')}</span></div>${ab.goal ? `<div class="item-body">${esc(ab.goal)}</div>` : ''}`
    : '<p class="muted">Belum ada brief aktif. Buat brief pertama di halaman Briefs, lalu jadikan aktif.</p>';
  const rd = drafts.slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).slice(0, 5);
  $('dash-recent-drafts').innerHTML = rd.length ? rd.map(d => {
    const br = d.briefId ? briefById(d.briefId) : null;
    return `<button type="button" class="mini-item" data-action="open-draft" data-id="${esc(d.id)}"><span><span class="mini-title">${esc(d.title)}</span><div class="mini-meta">${esc(FORMAT_LABELS[d.format] || d.format)}${br ? ' · ' + esc(br.title) : ''}</div></span><span class="mini-meta">${fmtDate(d.updatedAt)}</span></button>`;
  }).join('') : '<p class="muted">Belum ada draft. Buat draft pertama di Draft Studio.</p>';
  const rr = runs.slice().reverse().slice(0, 5);
  $('dash-recent-runs').innerHTML = rr.length ? rr.map(r => `<div class="mini-item" style="cursor:default"><span><span class="mini-title">${esc(ENGINE_LABELS[r.engine] || r.engine)} · ${esc(FORMAT_LABELS[r.format] || r.task || 'AI')}</span><div class="mini-meta">${esc(String(r.output || '').slice(0, 70))}</div></span><span class="mini-meta">${fmtDate(r.ts)}</span></div>`).join('') : '<p class="muted">Belum ada panggilan AI pada proyek ini.</p>';
}

/* ---------- Global clicks ---------- */
document.addEventListener('click', async (e) => {
  const infoBtn = e.target.closest('.info-i');
  if (infoBtn) {
    const wasOpen = infoBtn.classList.contains('open');
    document.querySelectorAll('.info-i.open').forEach(b => b.classList.remove('open'));
    if (!wasOpen) infoBtn.classList.add('open');
    return;
  }
  document.querySelectorAll('.info-i.open').forEach(b => b.classList.remove('open'));
  const btn = e.target.closest('[data-action]'); if (!btn) return;
  const { action, id, idx } = btn.dataset;
  try {
    if (action === 'del-research') { if (confirm('Hapus catatan riset ini?')) { await del('/api/research/' + id); await loadState(); } }
    if (action === 'del-slang') { if (confirm('Hapus istilah slang ini?')) { await del('/api/slang/' + id); await loadState(); } }
    if (action === 'del-swipe') { if (confirm('Hapus dari swipe file?')) { await del('/api/swipe/' + id); await loadState(); } }
    if (action === 'del-brief') {
      const b = briefById(id);
      if (confirm(`Hapus brief "${b ? b.title : ''}"? Draft dan chat yang tertaut akan kehilangan brief ini.`)) {
        await del('/api/briefs/' + id);
        if (editingBriefId === id) resetBriefForm();
        if (activeBriefId === id) { activeBriefId = null; persistSelection(); }
        await loadState(); toast('Brief dihapus.');
      }
    }
    if (action === 'set-active-brief') {
      activeBriefId = id; persistSelection();
      $('gen-brief-select').dataset.key = '';
      await loadState();
      toast('Brief aktif diganti. Brief ini sekarang menyertai tugas AI.');
    }
    if (action === 'edit-brief') {
      const b = briefById(id); if (!b) return;
      if (briefDirty && !confirm('Isi form brief belum disimpan. Ganti dengan brief ini?')) return;
      editingBriefId = id;
      fillBriefForm(b);
      briefDirty = false;
      $('btn-save-need-brief').textContent = 'Update brief';
      $('btn-cancel-brief-edit').classList.remove('hidden');
      $('brief-form-note').textContent = 'Mengedit: ' + b.title;
      $('b-title').scrollIntoView({ behavior: 'smooth', block: 'center' });
      $('b-title').focus();
    }
    if (action === 'brief-to-generator') {
      const b = briefById(id); if (!b) return;
      activeBriefId = id; persistSelection();
      $('gen-brief-select').value = id;
      const fmt = needFormat(b.need);
      if (GENERATOR_FORMATS.some(f => f.key === fmt)) { selectedGenFormat = fmt; renderFormatCards(); }
      switchTab('generator');
      toast('Brief aktif dibawa ke Generator.');
    }
    if (action === 'open-draft') await openDraft(id);
    if (action === 'dash-goto-briefs') { switchTab('briefs'); }
    if (action === 'copy-run') { const r = S.aiRuns.find(x => x.id === id); if (r) toast(await copyText(r.output) ? 'Hasil disalin.' : 'Gagal menyalin.'); }
    if (action === 'save-run-draft') {
      const r = S.aiRuns.find(x => x.id === id); if (!r) return;
      // Simpan ke proyek asal run, bukan proyek yang kebetulan terbuka.
      if (!S.projects.some(p => p.id === r.projectId)) return toast('Proyek asal hasil ini sudah tidak ada. Pakai Copy result.');
      if (!await selectProject(r.projectId)) return;
      const ok = await createAndOpenDraft({ projectId: r.projectId, briefId: briefById(r.briefId) ? r.briefId : null, format: r.format || 'bebas', title: `Dari riwayat AI - ${fmtDate(r.ts)}`, content: r.output });
      if (ok) toast('Tersimpan sebagai draft.');
    }
    if (action === 'apply-version') {
      const d = draft(); const v = d && d.id === ed.id && d.versions[Number(idx)]; if (!v) return;
      if (await applyText(v.content, 'Otomatis sebelum menerapkan versi lama', 'pre-version-apply')) toast('Versi diterapkan. Isi sebelumnya disimpan sebagai versi.');
    }
    if (action === 'compare-version') {
      const d = draft(); const v = d && d.versions[Number(idx)]; if (!v) return;
      const pre = $('version-compare');
      pre.textContent = `Perbandingan: versi v${Number(idx) + 1} (-) melawan editor sekarang (+)\n\n` + diffLines(v.content || '', $('d-content').value);
      pre.classList.remove('hidden'); pre.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  } catch (err) { toast('Error: ' + err.message); }
});

/* ---------- Wiring ---------- */
function wire() {
  document.querySelectorAll('.info-i').forEach(b => { b.type = 'button'; });
  $('btn-new-project').onclick = safe(async () => {
    if (!await confirmLeaveProject()) return;
    const p = await post('/api/projects', { name: 'Proyek baru - ' + new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }) });
    if (!await leaveDraft()) return;
    selectedProjectId = p.project.id; selectedDraftId = null; selectedChatId = null; activeBriefId = null;
    persistSelection(); resetProjectPanels();
    await loadState(); loadDraftIntoEditor(); switchTab('project');
    toast('Proyek baru dibuat. Isi project knowledge dulu, lalu buat brief per kebutuhan.');
  }, $('btn-new-project'));
  $('btn-save-brief').onclick = safe(saveBrandContext, $('btn-save-brief'));
  $('btn-delete-project').onclick = safe(async () => {
    const p = project(); if (!p) return;
    if (!confirm(`Hapus proyek "${p.name}" beserta brief, draft, riset, dan chatnya? Tindakan ini tidak bisa dibatalkan.`)) return;
    const target = ed;
    target.dead = true; clearTimeout(saveTimer);
    try { await saveChain; await del('/api/projects/' + p.id); }
    catch (e) { target.dead = false; throw e; }
    brandDirtyFor = null; resetBriefForm(); resetProjectPanels();
    selectedProjectId = null; selectedDraftId = null; selectedChatId = null; activeBriefId = null; persistSelection();
    try { await loadState(); } finally { loadDraftIntoEditor(); }
    toast('Proyek dihapus.');
  }, $('btn-delete-project'));
  $('btn-export-project').onclick = safe(async () => {
    if (isDirty()) await flushDraft();
    const p = project(); if (!p) return toast('Pilih proyek dulu.');
    let md = `# ${p.name}\n\n- Klien: ${p.client || '-'}\n- Niche: ${p.niche || '-'}\n- Bahasa: ${p.language || '-'}\n- Platform: ${(p.platforms || []).join(', ')}\n\n## Audiens brand\n${p.audience || '-'}\n\n## Fakta produk\n${p.productFacts || '-'}\n\n## Brand voice\n${p.brandVoice || '-'}\n\n## Kata yang dihindari\n${p.avoidWords || '-'}\n`;
    md += '\n## Briefs per kebutuhan\n' + S.briefs.filter(b => b.projectId === p.id).map(b => `### ${b.title} (${needLabel(b.need)} / ${b.channel || '-'})\nGoal: ${b.goal || '-'}\nAngle: ${b.angle || '-'}\nMust include: ${b.mustInclude || '-'}\nAvoid: ${b.avoid || '-'}\nCTA: ${b.cta || '-'}\n`).join('\n');
    md += '\n## Riset dan suara audiens\n' + S.research.filter(r => r.projectId === p.id).map(r => `### [${r.kind}] ${r.title}\n${r.content}\n`).join('\n');
    md += '\n## Drafts\n' + S.drafts.filter(d => d.projectId === p.id).map(d => `### ${d.title} (${FORMAT_LABELS[d.format] || d.format})\n\n${d.content}\n`).join('\n');
    downloadFile(p.name.replace(/[^\w-]+/g, '-').toLowerCase() + '.md', md);
  });
  $('btn-export-data').onclick = safe(async () => {
    if (isDirty()) await flushDraft();
    const r = await api('/api/export');
    downloadFile(`coopy-data-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(r.data, null, 2), 'application/json');
    toast('Data diekspor.');
  }, $('btn-export-data'));
  $('btn-import-data').onclick = () => $('import-file').click();
  $('import-file').onchange = safe(async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    let data;
    try { data = JSON.parse(await file.text()); } catch { throw new Error('File bukan JSON yang valid.'); }
    if (data && data.data) data = data.data;
    if (!confirm(`Import "${file.name}"? Seluruh data yang sekarang akan diganti. Sebaiknya export dulu sebagai cadangan.`)) return;
    if (!await confirmLeaveProject()) return;
    await post('/api/import', { data });
    ed.dead = true; clearTimeout(saveTimer); resetProjectPanels();
    try { await loadState(); } finally { loadDraftIntoEditor(); }
    toast('Data berhasil diimport.');
  });
  $('btn-refresh-health').onclick = async () => { await loadHealth(); toast('Status AI diperbarui.'); };
  $('status-pill').onclick = async () => { await loadHealth(); toast('Status AI diperbarui.'); };
  $('tour-btn').onclick = () => startTour(false);
  $('btn-start-tour').onclick = () => startTour(false);
  $('qa-tour').onclick = () => startTour(false);
  $('qa-new-brief').onclick = () => { switchTab('briefs'); setTimeout(() => $('b-title').focus(), 350); };
  $('qa-new-chat').onclick = safe(async () => { switchTab('chat'); await newChat(); });
  $('qa-fetch-trends').onclick = async () => { switchTab('research'); await fetchTrends(); };
  $('engine-select').onchange = async (e) => { updateStatusPill(); await refreshModelOptions(e.target.value); };
  $('model-select').onchange = () => {};
  $('btn-open-settings').onclick = async () => { await ensureSettingsModelSelects(); $('settings-modal').classList.remove('hidden'); };
  $('btn-close-settings').onclick = () => $('settings-modal').classList.add('hidden');
  $('settings-modal').addEventListener('click', (e) => { if (e.target === e.currentTarget) e.currentTarget.classList.add('hidden'); });
  $('btn-save-settings').onclick = safe(saveSettings, $('btn-save-settings'));
  $('btn-import-keys').onclick = importKeys;

  $('brief-form').addEventListener('submit', saveBriefForm);
  $('btn-cancel-brief-edit').onclick = () => { resetBriefForm(); };
  $('btn-auto-title').onclick = autoTitle;
  $('b-need').addEventListener('change', (e) => {
    const n = NEEDS()[e.target.value];
    if (n && n.channel && !$('b-channel').value) $('b-channel').value = n.channel;
  });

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

  $('btn-new-draft').onclick = safe(newDraft, $('btn-new-draft'));
  $('btn-save-draft').onclick = safe(() => saveDraft(), $('btn-save-draft'));
  $('btn-save-version').onclick = safe(() => saveDraft({ note: 'Simpan manual', source: 'editor' }), $('btn-save-version'));
  $('btn-copy-draft').onclick = async () => toast(await copyText($('d-content').value) ? 'Teks draft disalin.' : 'Gagal menyalin.');
  $('btn-download-draft').onclick = () => {
    const d = draft();
    downloadFile(((d && d.title) || 'draft').replace(/[^\w-]+/g, '-').toLowerCase() + '.md',
      `# ${$('d-title').value || 'Draft'}\n\n${$('d-content').value}`);
  };
  $('btn-delete-draft').onclick = safe(async () => {
    const d = draft(); if (!d) return;
    if (!confirm(`Hapus draft "${d.title}"?`)) return;
    const target = ed;
    target.dead = true; clearTimeout(saveTimer);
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
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveDraft().catch(err => toast('Error simpan: ' + err.message)); }
  });
  ['input', 'change'].forEach(type => {
    $('tab-project').addEventListener(type, () => { if (selectedProjectId) { brandDirtyFor = selectedProjectId; brandRev++; } });
    $('brief-form').addEventListener(type, () => { briefDirty = true; briefRev++; });
  });
  $('btn-auto-title').addEventListener('click', () => { briefDirty = true; briefRev++; });
  window.addEventListener('beforeunload', (e) => {
    if (isDirty() || brandDirtyFor || briefDirty) { e.preventDefault(); e.returnValue = ''; }
  });
  // Di HP tab sering ditutup tanpa beforeunload: simpan saat halaman disembunyikan.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && isDirty()) flushDraft().catch(() => {}); });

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

  $('btn-add-slang').onclick = safe(async () => {
    if (!$('s-term').value.trim()) return toast('Istilah slang wajib diisi.');
    await post('/api/slang', { term: $('s-term').value, meaning: $('s-meaning').value, exampleGood: $('s-good').value, exampleBad: $('s-bad').value, platform: $('s-platform').value, expiresAt: $('s-expires').value });
    ['s-term', 's-meaning', 's-good', 's-bad', 's-platform', 's-expires'].forEach(i => { $(i).value = ''; });
    await loadState(); toast('Slang tersimpan, akan dibaca AI.');
  }, $('btn-add-slang'));
  $('btn-add-swipe').onclick = safe(async () => {
    if (!$('sw-text').value.trim()) return toast('Teks copy wajib diisi.');
    await post('/api/swipe', { projectId: null, format: $('sw-format').value, text: $('sw-text').value, whyItWorks: $('sw-why').value, metric: $('sw-metric').value });
    ['sw-text', 'sw-why', 'sw-metric'].forEach(i => { $(i).value = ''; });
    await loadState(); toast('Swipe file tersimpan.');
  }, $('btn-add-swipe'));

  $('btn-refresh-logs').onclick = loadLogs;
}

/* ---------- Guided tour (spotlight bertahap) ---------- */
const T_STEPS = [
  [null, null, 'Welcome to Coopy', 'Panduan singkat ini menunjukkan bagian penting Coopy: proyek, pengetahuan proyek, brief per kebutuhan, chat AI, dan studio draft. Bisa dilewati kapan saja dan diputar ulang dari tombol Guide.'],
  ['dashboard', '#project-list', 'Projects', 'Daftar proyekmu ada di sidebar. Satu proyek berarti satu brand atau klien. Semua brief, draft, riset, dan chat di dalamnya mengikuti proyek yang dipilih.'],
  ['dashboard', '#status-pill', 'Engine status', 'Tombol ini menunjukkan mesin AI yang sedang dipakai dan status onlinenya. Klik untuk memeriksa ulang status semua mesin.'],
  ['dashboard', '#engine-select', 'AI engine', 'Pilih mesin AI di sini. OpenCode, Claude Code, Codex, dan Antigravity memakai langganan yang sudah login di laptopmu.'],
  ['dashboard', '#model-select', 'Model', 'Model dipilih dari daftar yang dimuat langsung dari CLI di mesinmu. Pilihan Default mengikuti pengaturan bawaan mesin tersebut.'],
  ['dashboard', '#dash-stats', 'Dashboard', 'Ringkasan isi proyek: jumlah brief, draft, catatan riset, chat, dan panggilan AI. Fungsinya memberi gambaran cepat tanpa membuka tiap halaman.'],
  ['project', '#tab-project .card', 'Project knowledge', 'Halaman ini khusus pengetahuan tentang proyeknya sendiri: audiens, fakta produk, brand voice, dan kata yang dilarang. Halaman ini terpisah dari brief kebutuhan.'],
  ['briefs', '.brief-form-card', 'Needs briefs', 'Setiap kebutuhan dibuatkan brief sendiri. Brief Instagram organic terpisah dari Meta Ads dan Google Ads.'],
  ['chat', '.chat-main', 'AI Chat', 'Ruang sparring dengan AI per proyek dan per brief. Pakai untuk riset angle, kritik draft, atau bedah tren sebelum menulis.'],
  ['draft', '#d-content', 'Draft Studio', 'Tulis draft kasar di sini, simpan versi sebelum menulis ulang, lalu pakai AI untuk mengembangkan, mengkritik, atau memeriksa kepatuhan.'],
  ['methodology', '#tab-methodology .card', 'Methodology', 'Aturan lengkap ada di sini: format voice over, batas Google Ads, aturan OOH, artikel SEO/GEO answer-first, dan kepatuhan iklan.'],
];
const TOUR = { i: 0, auto: false, el: null, timer: 0, onResize: null };
function tourPrefs() { try { return { auto: true, seen: false, ...JSON.parse(localStorage.getItem('cs_tour') || '{}') }; } catch { return { auto: true, seen: false }; } }
function tourSave(p) { localStorage.setItem('cs_tour', JSON.stringify(p)); }
function tourTargetEl(sel) {
  if (!sel) return null;
  const el = document.querySelector(sel);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return (r.width > 4 && r.height > 0) ? el : el;
}
function startTour(auto = false) {
  tourClose(false);
  const el = document.createElement('div');
  el.className = 'tour';
  el.innerHTML = `<div class="tour-hole"></div><div class="tour-card" role="dialog" aria-modal="true" aria-labelledby="tour-title" aria-describedby="tour-text" tabindex="-1">
    <div class="tour-count"></div><h3 id="tour-title"></h3><p id="tour-text"></p>
    <div class="tour-nav"><button class="tour-link" type="button" data-t="skip">Skip</button><span class="grow"></span>
      <button class="btn small" type="button" data-t="back">Back</button><button class="btn small primary" type="button" data-t="next">Next</button></div>
    ${auto ? '<button class="tour-link tour-off" type="button" data-t="off">Jangan tampilkan panduan otomatis lagi</button>' : ''}</div>`;
  document.body.appendChild(el);
  Object.assign(TOUR, { i: 0, auto, el });
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-t]'); if (!b) return;
    const t = b.dataset.t;
    if (t === 'next') tourMove(1);
    else if (t === 'back') tourMove(-1);
    else { if (t === 'off') tourSave({ auto: false, seen: true }); tourClose(true); }
  });
  el.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  el.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  TOUR.onResize = () => tourPlace();
  window.addEventListener('resize', TOUR.onResize);
  tourShow();
}
function tourMove(d) {
  if (TOUR.i + d >= T_STEPS.length) { tourClose(true); return; }
  TOUR.i = Math.max(0, TOUR.i + d);
  tourShow();
}
function tourShow() {
  if (!TOUR.el) return;
  const [tab, sel, title, text] = T_STEPS[TOUR.i];
  const last = TOUR.i === T_STEPS.length - 1;
  if (tab) switchTab(tab);
  const target = tourTargetEl(sel);
  if (tab && sel && !target) {
    if (TOUR.i < T_STEPS.length - 1) { TOUR.i++; tourShow(); return; }
    tourClose(true); return;
  }
  TOUR.el.querySelector('.tour-count').textContent = `${TOUR.i + 1} of ${T_STEPS.length}`;
  TOUR.el.querySelector('#tour-title').textContent = title;
  TOUR.el.querySelector('#tour-text').textContent = text;
  TOUR.el.querySelector('[data-t="back"]').hidden = TOUR.i === 0;
  TOUR.el.querySelector('[data-t="next"]').textContent = last ? 'Done' : 'Next';
  TOUR.el.querySelector('[data-t="skip"]').hidden = last;
  if (target && (window.innerWidth <= 900 || !target.closest('#sidebar, #topbar'))) {
    target.scrollIntoView({ behavior: 'instant', block: 'center' });
  }
  clearTimeout(TOUR.timer);
  TOUR.timer = setTimeout(tourPlace, 180);
  requestAnimationFrame(tourPlace);
  const nb = TOUR.el.querySelector('[data-t="next"]');
  if (nb) nb.focus({ preventScroll: true });
}
function tourPlace() {
  if (!TOUR.el) return;
  const hole = TOUR.el.querySelector('.tour-hole');
  const card = TOUR.el.querySelector('.tour-card');
  const [, sel] = T_STEPS[TOUR.i];
  const target = tourTargetEl(sel);
  const narrow = window.innerWidth <= 640;
  const W = window.innerWidth, H = window.innerHeight, gap = 14, pad = 6;
  card.classList.toggle('sheet', narrow);
  card.style.left = card.style.top = '';
  const cw = card.offsetWidth, ch = card.offsetHeight;
  if (!target) {
    Object.assign(hole.style, { left: `${W / 2}px`, top: `${H / 2}px`, width: '0px', height: '0px', borderWidth: '0px' });
    if (!narrow) Object.assign(card.style, { left: `${Math.max(12, (W - cw) / 2)}px`, top: `${Math.max(12, (H - ch) / 2)}px` });
    return;
  }
  const r = target.getBoundingClientRect();
  const fixed = !!target.closest('#sidebar, #topbar');
  const left = Math.max(4, r.left - pad);
  const top = Math.max(4, r.top - pad);
  const right = Math.min(W - 4, r.right + pad);
  let bottom = Math.min(H - 4, Math.max(r.bottom + pad, top + 40));
  const limit = narrow ? H - 4 : fixed ? H - 8 : Math.min(H - 8, top + H * 0.62);
  bottom = Math.max(top + 40, Math.min(limit, bottom));
  Object.assign(hole.style, { left: `${left}px`, top: `${top}px`, width: `${Math.max(0, right - left)}px`, height: `${bottom - top}px`, borderWidth: '2px' });
  if (narrow) return;
  const clampX = (x) => Math.max(12, Math.min(W - cw - 12, x));
  const clampY = (y) => Math.max(12, Math.min(H - ch - 12, y));
  let x, y;
  if (H - bottom >= ch + gap + 8) { x = clampX(left); y = bottom + gap; }
  else if (top >= ch + gap + 8) { x = clampX(left); y = top - ch - gap; }
  else if (W - right >= cw + gap + 8) { x = right + gap; y = clampY(top); }
  else if (left >= cw + gap + 8) { x = left - cw - gap; y = clampY(top); }
  else { x = W - cw - 24; y = H - ch - 24; }
  Object.assign(card.style, { left: `${x}px`, top: `${y}px` });
}
function tourClose(markSeen) {
  if (TOUR.el) TOUR.el.remove();
  TOUR.el = null;
  clearTimeout(TOUR.timer);
  if (TOUR.onResize) { window.removeEventListener('resize', TOUR.onResize); TOUR.onResize = null; }
  if (markSeen && TOUR.auto) tourSave({ ...tourPrefs(), seen: true });
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && TOUR.el) tourClose(true);
});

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
    const prefs = tourPrefs();
    if (params.get('tour') === '1') setTimeout(() => startTour(false), 900);
    else if (params.get('tour') !== '0' && prefs.auto && !prefs.seen) setTimeout(() => startTour(true), 1100);
  } catch (e) {
    $('engine-status').innerHTML = '<span class="e-no">Gagal memuat server lokal: ' + esc(e.message) + '</span>';
  }
})();
