'use strict';
/* Jalur data Coopy. Tiga mode:
   local  : halaman disajikan server.js di laptop, request diteruskan apa adanya.
   bridge : halaman di GitHub Pages, data dan AI memakai Coopy di laptop (kode pairing).
   app    : jendela coopy-app.py, permintaan diteruskan aplikasi (tanpa kode pairing di halaman).
   browser: laptop tidak terjangkau, data di browser ini, AI lewat OpenRouter atau salin prompt. */
(function () {
  const LS = { token: 'coopy.pair', url: 'coopy.bridgeUrl', store: 'coopy.store', key: 'coopy.orKey', model: 'coopy.orModel' };
  const get = (k) => localStorage.getItem(k) || '';
  const isLocalPage = ['127.0.0.1', 'localhost'].includes(location.hostname) || location.hostname.endsWith('.ts.net');
  const realFetch = window.fetch.bind(window);

  const pair = new URLSearchParams(location.hash.slice(1)).get('pair');
  if (pair) {
    localStorage.setItem(LS.token, pair);
    history.replaceState(null, '', location.pathname + location.search);
  }

  /* Di Tailscale halaman disajikan server sendiri, tetapi tetap butuh kode pairing. */
  const bridgeBase = () => isLocalPage ? '' : (get(LS.url) || 'http://127.0.0.1:4173').replace(/\/+$/, '');
  const withToken = (opts = {}) => ({ ...opts, headers: { ...(opts.headers || {}), ...(get(LS.token) ? { 'X-Coopy-Token': get(LS.token) } : {}) } });

  const json = (code, data) => new Response(JSON.stringify(data), { status: code, headers: { 'Content-Type': 'application/json' } });

  /* ---------- Mode browser ---------- */
  const DEFAULT_MODELS = { openrouter: 'openai/gpt-4o-mini' };
  let app = null;
  function browserApp() {
    if (app) return app;
    const core = window.CoopyCore;
    let store, seen;
    const raw = get(LS.store);
    if (raw) {
      try { store = JSON.parse(raw); if (!core.validStore(store)) throw new Error('struktur'); }
      catch { localStorage.setItem(LS.store + '.rusak', raw); store = core.seedStore(); }
    } else store = core.seedStore();
    const saveStore = () => {
      try { seen = JSON.stringify(store); localStorage.setItem(LS.store, seen); }
      catch { throw new Error('Penyimpanan browser penuh. Export data lalu hapus yang lama.'); }
    };
    /* Tab lain bisa menulis lebih dulu: muat ulang sebelum dipakai supaya tidak saling menimpa. */
    const refresh = () => {
      const latest = get(LS.store);
      if (!latest || latest === seen) return;
      try { const d = JSON.parse(latest); if (!core.validStore(d)) return; for (const k of Object.keys(store)) delete store[k]; Object.assign(store, d); seen = latest; } catch {}
    };
    const modelFor = (engine, override) => String(override || '').trim() || get(LS.model) || DEFAULT_MODELS[engine] || '';
    const unavailable = async () => { throw new Error('Riset web butuh Coopy di laptop (tidak tersedia di mode browser).'); };
    async function runAI(engine, override, prompt) {
      if (engine !== 'openrouter') throw new Error('Mesin ini hanya ada di laptop. Di mode browser pilih OpenRouter atau Prompt only.');
      const key = get(LS.key);
      if (!key) throw new Error('Isi API key OpenRouter lewat tombol koneksi di bilah atas.');
      const r = await realFetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model: modelFor(engine, override), messages: [{ role: 'system', content: core.PERSONA }, { role: 'user', content: prompt }], temperature: 0.75 }),
        signal: AbortSignal.timeout(300000),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(`HTTP ${r.status}: ${(j.error && j.error.message) || 'OpenRouter menolak'}`);
      refresh();
      return String(j.choices?.[0]?.message?.content || '').trim();
    }
    const masked = () => ({ hasOpenRouter: !!get(LS.key), hasOpenAI: false, hasAnthropic: false, models: { ...DEFAULT_MODELS, ...(get(LS.model) ? { openrouter: get(LS.model) } : {}) } });
    const core_ = core.createApp({ store, saveStore, backup: () => {}, logInfo: () => {}, logWarn: () => {}, logError: () => {},
      runAI, modelFor, maskedSettings: masked, defaultModels: DEFAULT_MODELS,
      fetchGoogleTrendsID: unavailable, fetchWebSearch: unavailable, fetchPageText: unavailable });
    saveStore();
    app = { handle: core_.handle, masked, refresh };
    return app;
  }

  async function browserFetch(path, opts) {
    const method = (opts.method || 'GET').toUpperCase();
    const p = new URL(path, 'http://x').pathname;
    const body = opts.body ? JSON.parse(opts.body) : {};
    const a = browserApp();
    if (p === '/api/health') {
      const off = { found: false, version: null };
      return json(200, { ok: true, engines: { opencode: off, claude: off, codex: off, agy: off }, api: a.masked(), app: 'Coopy', mode: 'browser' });
    }
    if (p === '/api/models') return json(200, { ok: true, defaults: DEFAULT_MODELS, models: { opencode: [], claude: [], codex: [], agy: [], openai: [], anthropic: [],
      openrouter: ['openai/gpt-4o-mini', 'openrouter/free', 'google/gemini-3-flash-preview'] } });
    if (p === '/api/logs') return json(200, { ok: true, file: null, lines: [] });
    if (p === '/api/settings/import-local') return json(200, { ok: true, imported: [], settings: a.masked() });
    if (p === '/api/settings') {
      const k = body.keys?.openrouter;
      if (typeof k === 'string') k.trim() ? localStorage.setItem(LS.key, k.trim()) : localStorage.removeItem(LS.key);
      if (body.models?.openrouter !== undefined) localStorage.setItem(LS.model, String(body.models.openrouter).trim());
      return json(200, { ok: true, settings: a.masked() });
    }
    try { a.refresh(); const out = await a.handle(method, p, body); return json(out.code, out.data); }
    catch (e) { return json(500, { ok: false, error: String(e.message || e) }); }
  }

  /* ---------- Aplikasi desktop ---------- */
  const native = window.webkit?.messageHandlers?.coopy;
  async function appFetch(path, opts = {}) {
    const out = JSON.parse(await native.postMessage(JSON.stringify({ path, method: opts.method, body: opts.body ?? null })));
    return new Response(out.body, { status: out.status, headers: { 'Content-Type': 'application/json' } });
  }

  /* ---------- Pilih mode sekali saat halaman dibuka ---------- */
  async function probe() {
    if (native && !isLocalPage) {
      try { if ((await appFetch('/api/ping')).ok) return { mode: 'app' }; } catch { /* lanjut ke mode browser */ }
      return { mode: 'browser', why: 'Server Coopy di laptop tidak menjawab. Tutup lalu buka lagi aplikasinya.' };
    }
    if (isLocalPage && !location.hostname.endsWith('.ts.net')) return { mode: 'local' };
    if (!isLocalPage && !get(LS.token)) return { mode: 'browser', why: 'Belum dipasangkan dengan laptop.' };
    try {
      const r = await realFetch(bridgeBase() + '/api/state', withToken({ signal: AbortSignal.timeout(60000) }));
      if (r.ok) return { mode: isLocalPage ? 'local' : 'bridge' };
      return { mode: isLocalPage ? 'local' : 'browser', why: r.status === 401 ? 'Kode pairing salah.' : `Laptop menolak (${r.status}).` };
    } catch { return { mode: 'browser', why: 'Laptop tidak terjangkau dari browser ini.' }; }
  }
  const ready = probe();

  window.coopyFetch = async (path, opts = {}) => {
    const { mode } = await ready;
    if (mode === 'browser') return browserFetch(path, opts);
    if (mode === 'app') return appFetch(path, opts);
    return realFetch(bridgeBase() + path, withToken(opts));
  };

  /* ---------- Tombol status koneksi ---------- */
  const LABEL = { local: 'Laptop (lokal)', bridge: 'Tersambung ke laptop', app: 'Tersambung ke laptop', browser: 'Mode browser' };
  function openDialog(state) {
    const d = document.createElement('dialog');
    d.className = 'conn-dialog';
    d.innerHTML = `<form method="dialog">
      <h3>Koneksi Coopy</h3><p data-why></p>
      <label>Kode pairing laptop<input name="token" type="password" autocomplete="off"></label>
      <label>Alamat Coopy di laptop<input name="url" type="url" placeholder="http://127.0.0.1:4173"></label>
      <label>API key OpenRouter (mode browser)<input name="key" type="password" autocomplete="off"></label>
      <p class="muted">Kode pairing: jalankan <code>./start.sh pair</code> di laptop. Data mode browser terpisah dari data laptop, pindahkan lewat Export dan Import.</p>
      <menu><button value="cancel">Batal</button><button value="save">Simpan dan muat ulang</button></menu></form>`;
    d.querySelector('[data-why]').textContent = `${LABEL[state.mode]}. ${state.why || ''}`;
    const f = d.querySelector('form');
    f.token.value = get(LS.token); f.url.value = get(LS.url); f.key.value = get(LS.key);
    d.addEventListener('close', () => {
      if (d.returnValue === 'save') {
        for (const [k, v] of [[LS.token, f.token.value], [LS.url, f.url.value], [LS.key, f.key.value]]) v.trim() ? localStorage.setItem(k, v.trim()) : localStorage.removeItem(k);
        location.reload();
      }
      d.remove();
    });
    document.body.appendChild(d); d.showModal();
  }
  document.addEventListener('DOMContentLoaded', async () => {
    const slot = document.getElementById('conn-slot');
    if (!slot) return;
    const state = await ready;
    if ((state.mode === 'local' && !location.hostname.endsWith('.ts.net')) || state.mode === 'app') return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'conn-btn conn-' + state.mode; b.textContent = LABEL[state.mode];
    b.onclick = () => openDialog(state);
    slot.appendChild(b);
  });
})();
