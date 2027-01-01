'use strict';
/* Coopy (Cooperation Copywriting) - webapp lokal pribadi, bind 127.0.0.1 saja.
   Logika data dan prompt ada di public/core.js (dipakai juga oleh mode GitHub Pages).
   Backend Node.js tanpa dependensi eksternal.
   AI dipanggil dari CLI yang sudah terpasang di mesin ini
   (opencode, claude, codex, agy) atau API langsung bila key tersedia.
   Auto import key: dari database kredensial OpenCode v2, codex auth, dan environment. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const os = require('node:os');
const dns = require('node:dns').promises;
const net = require('node:net');

const IS_WIN = process.platform === 'win32';
const HOME_DIR = process.env.USERPROFILE || process.env.HOME || os.homedir();
const APP_DIR = __dirname;
const DATA_DIR = path.join(APP_DIR, 'data');
const PUBLIC_DIR = path.join(APP_DIR, 'public');
const LOG_DIR = path.join(DATA_DIR, 'logs');
const STORE_FILE = path.join(DATA_DIR, 'store.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const PORT = Number(process.env.PORT || 4173);
const HOST = '127.0.0.1';
const AI_TIMEOUT_MS = 300000;
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const TOKEN_FILE = path.join(DATA_DIR, 'token');
const SANDBOX_DIR = path.join(os.tmpdir(), `coopy-ai-${process.getuid ? process.getuid() : 'u'}`);
const core = require('./public/core.js');
const { seedStore, validStore, PERSONA } = core;

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(LOG_DIR, { recursive: true });

const uid = () => crypto.randomUUID();
const now = () => new Date().toISOString();
const todayStr = () => now().slice(0, 10);

/* ---------------- Logging ---------------- */
function logFileFor(dateStr) { return path.join(LOG_DIR, `coopy-${dateStr}.log`); }
function log(level, event, detail) {
  const line = `[${now()}] [${level}] ${event}${detail !== undefined ? ' ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''}`;
  try { fs.appendFileSync(logFileFor(todayStr()), line.replace(/\n/g, '\\n').slice(0, 2000) + '\n', 'utf8'); } catch {}
  if (level === 'ERROR') console.error(line); else console.log(line);
}
const logInfo = (e, d) => log('INFO', e, d);
const logWarn = (e, d) => log('WARN', e, d);
const logError = (e, d) => log('ERROR', e, d);

/* ---------------- Store, cadangan, token ---------------- */
fs.mkdirSync(BACKUP_DIR, { recursive: true, mode: 0o700 });
const readJSON = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const stamp = () => now().replace(/[:.]/g, '-');

/* File rusak tidak boleh diam diam diganti data demo: simpan salinannya, pulihkan dari cadangan, atau berhenti. */
function loadStore() {
  if (!fs.existsSync(STORE_FILE)) return seedStore();
  try { const d = readJSON(STORE_FILE); if (validStore(d)) return d; throw new Error('struktur tidak dikenal'); }
  catch (e) {
    const aside = `${STORE_FILE}.rusak-${stamp()}`;
    fs.copyFileSync(STORE_FILE, aside);
    logError('store.corrupt', { salinan: aside, error: e.message });
    for (const f of fs.readdirSync(BACKUP_DIR).sort().reverse()) {
      try { const d = readJSON(path.join(BACKUP_DIR, f)); if (validStore(d)) { logWarn('store.restored', { dari: f }); return d; } } catch {}
    }
    throw new Error(`data/store.json rusak dan tidak ada cadangan. Salinan: ${aside}`);
  }
}
function saveJSON(file, obj, mode = 0o600) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2), { encoding: 'utf8', mode });
  fs.renameSync(tmp, file);
  try { fs.chmodSync(file, mode); } catch {}
}
function backup(label = 'harian') {
  if (!fs.existsSync(STORE_FILE)) return;
  const name = label === 'harian' ? `${todayStr()}-harian.json` : `${stamp()}-${label}.json`;
  const dest = path.join(BACKUP_DIR, name);
  if (label === 'harian' && fs.existsSync(dest)) return;
  try {
    fs.copyFileSync(STORE_FILE, dest); fs.chmodSync(dest, 0o600);
    for (const old of fs.readdirSync(BACKUP_DIR).filter(f => f.endsWith('.json')).sort().slice(0, -60)) fs.unlinkSync(path.join(BACKUP_DIR, old));
  } catch (e) { logWarn('store.backup_failed', e.message); }
}

const store = loadStore();
let settings = {};
try { settings = readJSON(SETTINGS_FILE); }
catch (e) {
  if (fs.existsSync(SETTINGS_FILE)) fs.copyFileSync(SETTINGS_FILE, `${SETTINGS_FILE}.rusak-${stamp()}`);
  settings = { keys: {}, models: {} };
}
const saveStore = () => { backup(); saveJSON(STORE_FILE, store); };
const saveSettings = () => saveJSON(SETTINGS_FILE, settings);
backup();
if (!fs.existsSync(TOKEN_FILE)) fs.writeFileSync(TOKEN_FILE, crypto.randomBytes(24).toString('base64url'), { mode: 0o600 });
const TOKEN = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
for (const f of [STORE_FILE, SETTINGS_FILE, TOKEN_FILE]) { try { fs.chmodSync(f, 0o600); } catch {} }
if (!fs.existsSync(SETTINGS_FILE)) saveSettings();

/* ---------------- Auto import API keys ---------------- */
function importLocalKeys() {
  const imported = [];
  if (!settings.keys) settings.keys = {};
  const setIfAbsent = (name, value, source) => {
    if (value && typeof value === 'string' && value.trim() && !settings.keys[name]) {
      settings.keys[name] = value.trim(); imported.push(name);
      logInfo('settings.auto_import', { provider: name, source });
    }
  };
  // 1) OpenCode v2 credential DB
  try {
    const { DatabaseSync } = require('node:sqlite');
    const dbPath = path.join(process.env.XDG_DATA_HOME || path.join(HOME_DIR, '.local', 'share'), 'opencode', 'opencode.db');
    if (fs.existsSync(dbPath)) {
      const db = new DatabaseSync(dbPath, { readOnly: true });
      const rows = db.prepare("SELECT integration_id, value FROM credential WHERE active = 1").all();
      for (const r of rows) {
        try {
          const v = JSON.parse(r.value);
          if (r.integration_id === 'openrouter' && v.type === 'key' && v.key) setIfAbsent('openrouter', v.key, 'opencode credential db');
        } catch {}
      }
      db.close();
    }
  } catch (e) { logWarn('settings.auto_import_db_failed', String(e.message || e).slice(0, 200)); }
  // 2) Codex auth file (hanya bila berisi API key asli, bukan OAuth)
  try {
    const codexAuth = JSON.parse(fs.readFileSync(path.join(HOME_DIR, '.codex', 'auth.json'), 'utf8'));
    if (codexAuth.OPENAI_API_KEY) setIfAbsent('openai', codexAuth.OPENAI_API_KEY, 'codex auth.json');
  } catch {}
  // 3) Claude settings env
  try {
    const claudeSettings = JSON.parse(fs.readFileSync(path.join(HOME_DIR, '.claude', 'settings.json'), 'utf8'));
    if (claudeSettings.env && claudeSettings.env.ANTHROPIC_API_KEY) setIfAbsent('anthropic', claudeSettings.env.ANTHROPIC_API_KEY, 'claude settings env');
  } catch {}
  // 4) Environment variables
  setIfAbsent('openrouter', process.env.OPENROUTER_API_KEY, 'environment OPENROUTER_API_KEY');
  setIfAbsent('openai', process.env.OPENAI_API_KEY, 'environment OPENAI_API_KEY');
  setIfAbsent('anthropic', process.env.ANTHROPIC_API_KEY, 'environment ANTHROPIC_API_KEY');
  if (imported.length) saveSettings();
  return imported;
}
const importedAtStart = importLocalKeys();
logInfo('server.start_keys_checked', { autoImported: importedAtStart });

/* ---------------- Models ---------------- */
const DEFAULT_MODELS = {
  opencode: 'opencode/deepseek-v4.1-flash-free', claude: '', codex: 'gpt-5.6-luna', agy: '',
  openrouter: 'openai/gpt-4o-mini', openai: 'gpt-4o-mini', anthropic: 'claude-sonnet-4-5',
};
const modelFor = (engine, override) =>
  (override && String(override).trim()) || (settings.models && settings.models[engine]) || DEFAULT_MODELS[engine] || '';

const maskedSettings = () => ({
  hasOpenRouter: !!(settings.keys && settings.keys.openrouter),
  hasOpenAI: !!(settings.keys && settings.keys.openai),
  hasAnthropic: !!(settings.keys && settings.keys.anthropic),
  allowAgy: !!settings.allowAgy,
  models: { ...DEFAULT_MODELS, ...(settings.models || {}) },
});

/* ---------------- AI runners ---------------- */
const stripAnsi = (s) => String(s).replace(/\x1b\[[0-9;]*m/g, '').replace(/\r\n/g, '\n').trim();
const APPDATA = process.env.APPDATA || '', LOCAL = process.env.LOCALAPPDATA || '';
const EXE_CANDIDATES = IS_WIN ? {
  opencode: [path.join(APPDATA, 'npm', 'node_modules', '@opencode', 'cli', 'bin', 'opencode.exe'),
             path.join(LOCAL, 'Microsoft', 'WinGet', 'Links', 'opencode.exe')],
  claude: [path.join(LOCAL, 'Microsoft', 'WinGet', 'Links', 'claude.exe')],
  codex: [path.join(LOCAL, 'Programs', 'OpenAI', 'Codex', 'bin', 'codex.exe'),
          path.join(LOCAL, 'Microsoft', 'WinGet', 'Links', 'codex.exe')],
  agy: [path.join(LOCAL, 'agy', 'bin', 'agy.exe')],
} : Object.fromEntries(['opencode', 'claude', 'codex', 'agy'].map(n => [n, [
  path.join(HOME_DIR, '.local', 'bin', n),
  path.join(HOME_DIR, '.opencode', 'bin', n),
  path.join(HOME_DIR, '.npm-global', 'bin', n),
  path.join('/usr/local/bin', n),
  path.join('/usr/bin', n),
]]));
// Cari di kandidat tetap dulu, lalu di PATH (Linux: nama polos, Windows: .exe/.cmd).
function resolveExe(name) {
  const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
  const hit = (EXE_CANDIDATES[name] || []).find(isFile);
  if (hit) return hit;
  const exts = IS_WIN ? ['.exe', '.cmd'] : [''];
  for (const dir of String(process.env.PATH || '').split(path.delimiter).filter(Boolean)) {
    for (const ext of exts) { const p = path.join(dir, name + ext); if (isFile(p)) return p; }
  }
  return null;
}

function runProcess(exe, args, { stdin = '', timeoutMs = AI_TIMEOUT_MS, cwd = APP_DIR, env = process.env } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(exe, args, { cwd, windowsHide: true, env });
    let out = '', err = '', done = false;
    const timer = setTimeout(() => {
      if (!done) { done = true; try { child.kill(); } catch {} reject(new Error(`Timeout setelah ${Math.round(timeoutMs / 1000)} detik. Proses dihentikan.`)); }
    }, timeoutMs);
    child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
    child.stdin.on('error', () => {});
    child.stdout.on('data', d => { out += d; if (out.length > 400000) out = out.slice(-400000); });
    child.stderr.on('data', d => { err += d; if (err.length > 200000) err = err.slice(-200000); });
    child.on('error', e => { if (!done) { done = true; clearTimeout(timer); reject(e); } });
    child.on('close', code => {
      if (done) return; done = true; clearTimeout(timer);
      const text = stripAnsi(out);
      if (code === 0 && text) resolve(text);
      else {
        const cleanErr = stripAnsi(err);
        const errLines = cleanErr.split('\n').filter(l => /ERROR|error/i.test(l)).slice(-3);
        const detail = errLines.length ? '\n' + errLines.join('\n') : (cleanErr ? '\n' + cleanErr.slice(-1200) : '');
        reject(new Error(`Proses keluar dengan kode ${code}${detail}${!text && !err ? '\n(Tidak ada output. Cek login CLI di terminal.)' : ''}`));
      }
    });
    if (stdin) child.stdin.write(stdin);
    child.stdin.end();
  });
}

/* ---------------- Sandbox AI: teks saja, tanpa alat, tanpa instruksi/memori pribadi ----------------
   Prompt berisi bahan dari web dan komentar audiens, jadi mesin AI tidak boleh bisa menjalankan apa pun. */
function prepareSandbox() {
  const dirs = ['work', 'home', 'config/opencode/agents', 'codex'].map(d => path.join(SANDBOX_DIR, d));
  for (const d of dirs) fs.mkdirSync(d, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(SANDBOX_DIR, 'config/opencode/opencode.json'),
    JSON.stringify({ permissions: [{ action: '*', resource: '*', effect: 'deny' }] }));
  fs.writeFileSync(path.join(SANDBOX_DIR, 'config/opencode/agents/coopy.md'),
    `---\ndescription: Penulis teks tanpa alat\nmode: primary\npermissions:\n  - action: "*"\n    resource: "*"\n    effect: deny\n---\n${PERSONA}\n`);
  const auth = path.join(HOME_DIR, '.codex', 'auth.json'), link = path.join(SANDBOX_DIR, 'codex', 'auth.json');
  if (fs.existsSync(auth) && !fs.existsSync(link)) { try { fs.symlinkSync(auth, link); } catch {} }
  return path.join(SANDBOX_DIR, 'work');
}
/* Binary npm asli (bukan wrapper ~/.local/bin) supaya HOME sandbox tidak merusak pencarian node. */
function nvmExe(name) {
  const base = path.join(HOME_DIR, '.nvm', 'versions', 'node');
  try {
    for (const v of fs.readdirSync(base).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))) {
      const p = path.join(base, v, 'bin', name); if (fs.existsSync(p)) return p;
    }
  } catch {}
  return resolveExe(name);
}
const xdg = (env, fallback) => process.env[env] || path.join(HOME_DIR, fallback);

async function runOpencode(model, prompt) {
  const exe = nvmExe('opencode'); if (!exe) throw new Error('CLI opencode tidak ditemukan di mesin ini.');
  const cwd = prepareSandbox();
  const env = IS_WIN ? { ...process.env, XDG_CONFIG_HOME: path.join(SANDBOX_DIR, 'config') } : {
    ...process.env, HOME: path.join(SANDBOX_DIR, 'home'), XDG_CONFIG_HOME: path.join(SANDBOX_DIR, 'config'),
    XDG_DATA_HOME: xdg('XDG_DATA_HOME', '.local/share'), XDG_STATE_HOME: xdg('XDG_STATE_HOME', '.local/state'), XDG_CACHE_HOME: xdg('XDG_CACHE_HOME', '.cache'),
    PATH: path.dirname(exe) + path.delimiter + process.env.PATH,
  };
  const out = await runProcess(exe, ['run', '--standalone', '--agent', 'coopy', '--archived', ...(model ? ['--model', model] : [])], { stdin: prompt, cwd, env, timeoutMs: 180000 });
  return out.split('\n').filter(l => !/^\s*>\s+\S+\s+·/.test(l) && !/^! (retrying|agent)/.test(l)).join('\n').trim();
}

/* Cadangan saat model kena batas, meniru plugin model-router di laptop (plugin itu sengaja tidak dimuat di sandbox). */
const OPENCODE_ROUTE = ['opencode/deepseek-v4.1-flash-free', 'opencode/hy4-flash-free', 'claude-agent/sonnet', 'claude-agent/haiku',
  'openai/gpt-5.6-luna', 'openrouter/nvidia/nemotron-3-ultra-550b-a55b:free', 'openrouter/openrouter/free'];
const LIMITED = /(free usage|usage limit|rate.?limit|quota|out of credits|credit balance|spend limit|spending cap|overloaded|unavailable|capacity|too many requests|not logged in|model not found|kosong)/i;
const cooldown = new Map();

async function runOpencodeRouted(first, prompt, meta) {
  const chain = [...new Set([first, ...OPENCODE_ROUTE])].filter(Boolean);
  const ready = chain.filter(m => !(cooldown.get(m) > Date.now()));
  const failed = [];
  for (const m of ready.length ? ready : chain) {
    try {
      /* Model Claude lewat CLI claude: di sandbox OpenCode login-nya tidak terbaca. */
      const out = m.startsWith('claude-agent/') ? await runAI('claude', m.slice('claude-agent/'.length), prompt) : await runOpencode(m, prompt);
      if (!out) throw new Error('Jawaban kosong');
      meta.model = m;
      if (failed.length) logWarn('ai.fallback', { dipakai: m, dilewati: failed.length });
      return out;
    } catch (e) {
      const msg = String(e.message || e);
      if (!LIMITED.test(msg)) throw e;
      cooldown.set(m, Date.now() + 30 * 60000);
      failed.push(`${m}: ${msg.split('\n').pop().slice(0, 120)}`);
    }
  }
  throw new Error('Semua model OpenCode sedang tidak bisa dipakai.\n' + failed.join('\n'));
}

async function chatCompletions(url, apiKey, model, prompt, extraHeaders = {}) {
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}`, ...extraHeaders },
    body: JSON.stringify({ model, messages: [{ role: 'system', content: PERSONA }, { role: 'user', content: prompt }], temperature: 0.75 }),
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`HTTP ${r.status}: ${j.error?.message || j.message || JSON.stringify(j).slice(0, 500)}`);
  return (j.choices && j.choices[0] && j.choices[0].message.content || '').trim();
}

async function runAI(engine, modelOverride, prompt, meta = {}) {
  const model = modelFor(engine, modelOverride);
  switch (engine) {
    case 'opencode':
      return runOpencodeRouted(model, prompt, meta);
    case 'claude': {
      const exe = resolveExe('claude'); if (!exe) throw new Error('CLI claude tidak ditemukan di mesin ini.');
      return runProcess(exe, ['-p', '--output-format', 'text', '--safe-mode', '--tools', '', '--strict-mcp-config', '--no-session-persistence',
        '--system-prompt', PERSONA, ...(model ? ['--model', model] : [])], { stdin: prompt, cwd: prepareSandbox() });
    }
    case 'codex': {
      const exe = resolveExe('codex'); if (!exe) throw new Error('CLI codex tidak ditemukan di mesin ini.');
      const cwd = prepareSandbox();
      const off = ['shell_tool', 'unified_exec', 'apps', 'plugins', 'multi_agent', 'browser_use', 'computer_use', 'memories', 'hooks', 'view_image', 'image_generation'].flatMap(f => ['--disable', f]);
      const raw = await runProcess(exe, ['exec', '--json', '--skip-git-repo-check', '--ephemeral', '--ignore-user-config', '--ignore-rules', '-s', 'read-only', '-c', 'web_search="disabled"',
        ...off, ...(model ? ['-m', model] : []), '-'], { stdin: prompt, cwd, env: { ...process.env, CODEX_HOME: path.join(SANDBOX_DIR, 'codex') } });
      const texts = [];
      for (const line of raw.split('\n')) {
        try {
          const j = JSON.parse(line);
          if (j.type === 'item.completed' && j.item && j.item.type === 'agent_message' && j.item.text) texts.push(j.item.text);
        } catch {}
      }
      return texts.length ? texts.join('\n').trim() : raw;
    }
    case 'agy': {
      /* agy tidak punya opsi mematikan alat, jadi default nonaktif. */
      if (!settings.allowAgy) throw new Error('Antigravity dimatikan demi keamanan karena alatnya tidak bisa dinonaktifkan. Aktifkan dengan "allowAgy": true di data/settings.json bila kamu paham risikonya.');
      const exe = resolveExe('agy'); if (!exe) throw new Error('CLI agy tidak ditemukan di mesin ini.');
      return runProcess(exe, ['--print', prompt, '--mode', 'plan', '--disable-slash-commands', ...(model ? ['--model', model] : [])], { cwd: prepareSandbox() });
    }
    case 'openrouter': {
      const key = settings.keys.openrouter; if (!key) throw new Error('API key OpenRouter belum tersedia. Gunakan tombol import otomatis di Pengaturan atau isi manual.');
      return chatCompletions('https://openrouter.ai/api/v1/chat/completions', key, model || 'openai/gpt-4o-mini', prompt);
    }
    case 'openai': {
      const key = settings.keys.openai;
      if (!key) {
        if (resolveExe('codex')) {
          const codexModel = (modelOverride && !/^gpt-4/.test(modelOverride)) ? modelOverride : '';
          logWarn('ai.route_cli', { from: 'openai', to: 'codex', model: codexModel || 'default' });
          meta.model = codexModel || modelFor('codex', '');
          return runAI('codex', codexModel, prompt, meta);
        }
        throw new Error('API key OpenAI belum diisi dan CLI Codex tidak ditemukan. Gunakan Codex (login ChatGPT) atau isi API key di Pengaturan.');
      }
      return chatCompletions('https://api.openai.com/v1/chat/completions', key, model || 'gpt-4o-mini', prompt);
    }
    case 'anthropic': {
      const key = settings.keys.anthropic;
      if (!key) {
        if (resolveExe('claude')) {
          const mapped = /opus/i.test(model) ? 'opus' : /haiku/i.test(model) ? 'haiku' : 'sonnet';
          logWarn('ai.route_cli', { from: 'anthropic', to: 'claude', model: mapped });
          meta.model = mapped;
          return runAI('claude', mapped, prompt, meta);
        }
        throw new Error('API key Anthropic belum diisi dan CLI Claude Code tidak ditemukan. Gunakan Claude Code atau isi API key di Pengaturan.');
      }
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: model || 'claude-sonnet-4-5', max_tokens: 8192, system: PERSONA, messages: [{ role: 'user', content: prompt }] }),
        signal: AbortSignal.timeout(AI_TIMEOUT_MS),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${j.error?.message || JSON.stringify(j).slice(0, 500)}`);
      return (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
    }
    default: throw new Error(`Engine tidak dikenal: ${engine}`);
  }
}

const versionCache = new Map();
async function engineVersion(exe) {
  if (!exe) return null;
  const hit = versionCache.get(exe);
  if (hit && Date.now() - hit.at < 600000) return hit.v;
  let v;
  try { v = stripAnsi(await runProcess(exe, ['--version'], { timeoutMs: 8000 })).split('\n')[0].slice(0, 80); }
  catch { v = 'ada, versi gagal dibaca'; }
  versionCache.set(exe, { v, at: Date.now() });
  return v;
}

let aiActive = 0;
async function runAILimited(...a) {
  if (aiActive >= 3) throw new Error('Masih ada 3 permintaan AI berjalan. Tunggu salah satu selesai.');
  aiActive++;
  try { return await runAI(...a); } finally { aiActive--; }
}

/* Daftar model untuk dropdown */
let modelsCache = null;
async function getModels(force = false) {
  if (modelsCache && !force) return modelsCache;
  const out = {
    opencode: ['opencode/deepseek-v4.1-flash-free', 'opencode/muse-ember-1.1-free', 'opencode/big-pickle'],
    claude: ['sonnet', 'opus', 'haiku', 'fable'],
    codex: ['gpt-5.6-luna', 'gpt-6-luna', 'gpt-6-astra'],
    agy: [],
    openrouter: ['openai/gpt-4o-mini', 'openai/gpt-4.1-mini', 'openrouter/free', 'google/gemini-3-flash-preview'],
    openai: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1'],
    anthropic: ['claude-sonnet-4-5', 'claude-haiku-4-5', 'claude-opus-4-5'],
  };
  try {
    const ocExe = resolveExe('opencode');
    if (ocExe) {
      const listing = stripAnsi(await runProcess(ocExe, ['models'], { timeoutMs: 60000 }));
      const lines = listing.split('\n').map(s => s.trim()).filter(Boolean);
      const oc = lines.filter(l => l.startsWith('opencode/') || l.startsWith('openai/'));
      if (oc.length) out.opencode = oc;
      const orr = lines.filter(l => l.startsWith('openrouter/') && (l.endsWith(':free') || l.includes('latest') || /gpt-4o-mini|deepseek-chat|gemini-3-flash/.test(l))).map(l => l.slice('openrouter/'.length)).slice(0, 120);
      if (orr.length) out.openrouter = orr;
    }
  } catch (e) { logWarn('models.opencode_failed', String(e.message || e).slice(0, 300)); }
  try {
    const agyExe = resolveExe('agy');
    if (agyExe) {
      const listing = stripAnsi(await runProcess(agyExe, ['models'], { timeoutMs: 60000 }));
      const ids = listing.split('\n').map(l => l.split('\t')[0].trim()).filter(l => /^[a-z0-9][a-z0-9._-]*$/i.test(l) && l.includes('-'));
      if (ids.length) out.agy = [...new Set(ids)];
    }
  } catch (e) { logWarn('models.agy_failed', String(e.message || e).slice(0, 300)); }
  modelsCache = out;
  logInfo('models.loaded', { opencode: out.opencode.length, openrouter: out.openrouter.length, agy: out.agy.length });
  return out;
}
/* ---------------- Web fetch helpers ---------------- */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';
const stripTags = (h) => h.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
  .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
const decodeEntities = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");

async function fetchGoogleTrendsID() {
  const r = await fetch('https://trends.google.com/trending/rss?geo=ID', { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`Google Trends RSS HTTP ${r.status}`);
  const xml = await r.text();
  const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => {
    const g = (tag) => { const x = m[1].match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`)); return x ? decodeEntities(x[1].replace(/<!\[CDATA\[|\]\]>/g, '').trim()) : ''; };
    const traffic = m[1].match(/<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/);
    return { title: g('title'), link: g('link'), desc: g('description'), traffic: traffic ? traffic[1].trim() : '' };
  }).filter(i => i.title);
  return items.slice(0, 25);
}

function decodeBingUrl(href) {
  try {
    const u = new URL(href).searchParams.get('u');
    if (!u) return href;
    let s = u.replace(/^a[01]/, '').replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    const dec = Buffer.from(s, 'base64').toString('utf8');
    return dec.startsWith('http') ? dec : href;
  } catch { return href; }
}
async function fetchWebSearch(query) {
  const r = await fetch('https://www.bing.com/search?q=' + encodeURIComponent(query), { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`Pencarian web HTTP ${r.status}`);
  const html = await r.text();
  const results = [];
  const blocks = html.split(/<li class="b_algo"/).slice(1);
  for (const block of blocks) {
    if (results.length >= 6) break;
    const a = block.match(/<h2[^>]*>\s*<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
    if (!a) continue;
    const p = block.match(/<p[^>]*>([\s\S]*?)<\/p>/);
    const url = decodeBingUrl(decodeEntities(a[1]));
    if (/bing\.com/.test(url)) continue;
    results.push({ title: stripTags(a[2]), url, snippet: stripTags(p ? p[1] : '') });
  }
  return results;
}


/* Cegah bedah URL dipakai untuk mengintip layanan di laptop atau jaringan lokal. */
const privateIP = (ip) => /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip)
  || ip === '::' || ip === '::1' || /^f[cde]/i.test(ip) || /^::ffff:/i.test(ip);
/* Alamat diperiksa di dalam lookup koneksi itu sendiri, jadi DNS tidak bisa berganti di antara cek dan sambung. */
function publicLookup(hostname, opts, cb) {
  dns.lookup(hostname, { all: true }).then(list => {
    if (list.some(a => privateIP(a.address))) return cb(new Error('Alamat lokal atau jaringan pribadi tidak boleh diambil.'));
    opts.all ? cb(null, list) : cb(null, list[0].address, list[0].family);
  }, cb);
}
function getPublic(target) {
  return new Promise((resolve, reject) => {
    const u = new URL(target);
    if (!/^https?:$/.test(u.protocol)) return reject(new Error('URL harus diawali http:// atau https://'));
    const host = u.hostname.replace(/^\[|\]$/g, '');
    if (net.isIP(host) && privateIP(host)) return reject(new Error('Alamat lokal atau jaringan pribadi tidak boleh diambil.'));
    const req = require(u.protocol === 'https:' ? 'node:https' : 'node:http').get(u,
      { lookup: publicLookup, headers: { 'User-Agent': UA, 'Accept-Encoding': 'identity' }, signal: AbortSignal.timeout(25000) }, (res) => {
        const chunks = []; let size = 0;
        const done = () => resolve({ status: res.statusCode, location: res.headers.location, text: Buffer.concat(chunks).toString('utf8') });
        res.on('data', c => { chunks.push(c); size += c.length; if (size > 3_000_000) { done(); res.destroy(); } });
        res.on('end', done); res.on('error', reject);
      });
    req.on('error', reject);
  });
}
async function fetchPageText(url) {
  let r, target = url;
  for (let hop = 0; hop < 6; hop++) {
    r = await getPublic(target);
    if (r.status < 300 || r.status >= 400 || !r.location) break;
    target = new URL(r.location, target).href;
  }
  if (r.status < 200 || r.status >= 300) throw new Error(`HTTP ${r.status} saat mengambil halaman`);
  const html = r.text;
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '';
  let text = stripTags(html);
  return { title: decodeEntities(stripTags(title)), text: text.length > 15000 ? text.slice(0, 15000) + '\n...[teks halaman dipotong]' : text };
}

/* ---------------- HTTP ---------------- */
const app = core.createApp({ store, saveStore, backup, logInfo, logWarn, logError, runAI: runAILimited, modelFor, maskedSettings,
  defaultModels: DEFAULT_MODELS, fetchGoogleTrendsID, fetchWebSearch, fetchPageText });

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const LOCAL_HOSTS = new Set([`127.0.0.1:${PORT}`, `localhost:${PORT}`]);
const LOCAL_ORIGINS = new Set([...LOCAL_HOSTS].map(h => 'http://' + h));
const allowedOrigins = () => settings.allowedOrigins || ['https://biyooshi.github.io'];
const allowedHosts = () => settings.allowedHosts || [];
const sameToken = (t) => { const a = Buffer.from(String(t || '')), b = Buffer.from(TOKEN); return a.length === b.length && crypto.timingSafeEqual(a, b); };

function sendJSON(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  res.end(JSON.stringify(obj));
}
function readBody(req, limit = 6_000_000) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', c => { size += c.length; if (size <= limit) chunks.push(c); });
    req.on('error', reject);
    req.on('end', () => { if (size > limit) return reject(Object.assign(new Error('Data terlalu besar'), { status: 413 })); try { const s = Buffer.concat(chunks).toString('utf8'); resolve(s ? JSON.parse(s) : {}); } catch { reject(new Error('JSON tidak valid')); } });
  });
}

async function handleApi(req, res, url, remote) {
  const method = req.method, p = url.pathname;

  if (p === '/api/ping' && method === 'GET') return sendJSON(res, 200, { ok: true, app: 'Coopy' });
  if (p === '/api/health' && method === 'GET') {
    const names = ['opencode', 'claude', 'codex', 'agy'];
    const found = await Promise.all(names.map(async (n) => {
      const exe = resolveExe(n);
      const item = { found: !!exe, version: await engineVersion(exe) };
      if (n === 'agy') item.enabled = !!settings.allowAgy;
      return [n, item];
    }));
    return sendJSON(res, 200, { ok: true, time: now(), engines: Object.fromEntries(found), api: maskedSettings(), port: PORT, app: 'Coopy' });
  }
  if (p === '/api/models' && method === 'GET')
    return sendJSON(res, 200, { ok: true, models: await getModels(url.searchParams.get('refresh') === '1'), defaults: DEFAULT_MODELS });
  if (p === '/api/logs' && method === 'GET') {
    const want = Math.min(500, Math.max(10, Number(url.searchParams.get('lines')) || 200));
    const file = fs.readdirSync(LOG_DIR).filter(f => /^coopy-.*\.log$/.test(f)).sort().pop();
    const lines = file ? fs.readFileSync(path.join(LOG_DIR, file), 'utf8').split('\n').filter(Boolean).slice(-want) : [];
    return sendJSON(res, 200, { ok: true, file: file || null, lines });
  }
  /* Pengaturan dan key hanya boleh diubah dari laptop ini. */
  if (p.startsWith('/api/settings')) {
    if (remote) return sendJSON(res, 403, { error: 'Pengaturan hanya bisa diubah dari Coopy di laptop (127.0.0.1).' });
    if (method === 'POST' && p === '/api/settings/import-local') {
      const imported = importLocalKeys();
      return sendJSON(res, 200, { ok: true, imported, settings: maskedSettings() });
    }
    if (method === 'POST' && p === '/api/settings') {
      const b = await readBody(req);
      if (!settings.keys) settings.keys = {}; if (!settings.models) settings.models = {};
      for (const k of ['openrouter', 'openai', 'anthropic']) {
        if (typeof b.keys?.[k] === 'string' && b.keys[k].trim()) settings.keys[k] = b.keys[k].trim();
        if (b.keys && b.keys[k] === '') delete settings.keys[k];
      }
      if (b.models) for (const [k, v] of Object.entries(b.models)) settings.models[k] = String(v || '').trim();
      saveSettings();
      return sendJSON(res, 200, { ok: true, settings: maskedSettings() });
    }
  }
  const body = method === 'POST' || method === 'PUT' ? await readBody(req, p === '/api/import' ? 60_000_000 : undefined) : {};
  const out = await app.handle(method, p, body);
  return sendJSON(res, out.code, out.data);
}

const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url, `http://${HOST}`);
    const host = String(req.headers.host || '').toLowerCase(), origin = req.headers.origin;
    const localHost = LOCAL_HOSTS.has(host);
    /* Host asing ditolak (DNS rebinding). */
    if (!localHost && !allowedHosts().includes(host)) return sendJSON(res, 403, { error: 'Host ditolak' });
    const isApi = url.pathname.startsWith('/api/');
    const sameOrigin = !origin || LOCAL_ORIGINS.has(origin) || allowedHosts().some(h => origin === 'https://' + h);
    const remote = !localHost || !sameOrigin || (origin && !LOCAL_ORIGINS.has(origin));

    if (isApi) {
      if (!sameOrigin) {
        if (!allowedOrigins().includes(origin)) return sendJSON(res, 403, { error: 'Origin ditolak' });
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        if (req.method === 'OPTIONS') {
          res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE', 'Access-Control-Allow-Headers': 'Content-Type, X-Coopy-Token',
            'Access-Control-Allow-Private-Network': 'true', 'Access-Control-Max-Age': '600' });
          return res.end();
        }
      }
      if (!origin && /^cross-site$/.test(req.headers['sec-fetch-site'] || '')) return sendJSON(res, 403, { error: 'Origin ditolak' });
      if (remote && !sameToken(req.headers['x-coopy-token'])) return sendJSON(res, 401, { error: 'Kode pairing salah atau belum diisi.' });
      /* Form lintas situs tidak bisa mengirim application/json. */
      if ((req.method === 'POST' || req.method === 'PUT') && !/^application\/json\b/i.test(req.headers['content-type'] || ''))
        return sendJSON(res, 415, { error: 'Content-Type harus application/json' });
      const t0 = Date.now();
      await handleApi(req, res, url, remote);
      if (url.pathname !== '/api/health') log('INFO', 'http', { method: req.method, path: url.pathname, ms: Date.now() - t0 });
      return;
    }
    const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    const file = path.join(PUBLIC_DIR, rel);
    if (!file.startsWith(PUBLIC_DIR + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Tidak ditemukan');
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    logError('http.unhandled', { path: url && url.pathname, method: req.method, error: String(e.stack || e.message || e).slice(0, 1500) });
    try { sendJSON(res, e.status || 500, { ok: false, error: String(e.message || e) }); } catch {}
  }
});
server.on('error', (e) => { logError('server.listen_failed', e.message); process.exit(1); });

server.listen(PORT, HOST, () => {
  logInfo('server.listening', { url: `http://${HOST}:${PORT}`, dataDir: DATA_DIR, logDir: LOG_DIR });
  console.log(`\n  Coopy berjalan di http://${HOST}:${PORT}`);
  console.log(`  Data lokal: ${DATA_DIR}`);
  console.log(`  Log harian: ${LOG_DIR}`);
  console.log('  Tekan Ctrl+C untuk berhenti.\n');
});
process.on('uncaughtException', (e) => logError('process.uncaughtException', String(e.stack || e).slice(0, 1500)));
process.on('unhandledRejection', (e) => logError('process.unhandledRejection', String((e && e.stack) || e).slice(0, 1500)));