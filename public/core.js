'use strict';
/* Logika inti Coopy, dipakai bersama oleh server.js (Node) dan transport.js (browser, GitHub Pages). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CoopyCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
const uid = () => globalThis.crypto.randomUUID();
const now = () => new Date().toISOString();
const todayStr = () => now().slice(0, 10);
const COLLS = ['projects', 'briefs', 'drafts', 'research', 'slang', 'swipe', 'chats', 'aiRuns'];
const validStore = (d) => !!d && typeof d === 'object' && ['projects', 'drafts', 'research', 'slang', 'swipe'].every(k => Array.isArray(d[k]));

function seedStore() {
  const pid = uid(), ts = now();
  return {
    version: 2,
    projects: [{
      id: pid, name: 'DEMO · Kopi Nusantara', client: 'Brand Demo', niche: 'F&B, kopi rumahan',
      language: 'id', platforms: ['Instagram', 'TikTok', 'Threads'],
      audience: 'Pekerja remote 25 sampai 40 tahun yang membuat kopi sendiri di rumah setiap pagi.',
      productFacts: 'Biji arabika dataran tinggi, disangrai skala kecil, kemasan 200g. Ini contoh, ganti dengan fakta proyek aslimu.',
      brief: '',
      brandVoice: 'Bahasa Indonesia sehari hari, boleh sedikit Jaksel ringan, hindari kata premium experience. Sapaan memakai kamu.',
      avoidWords: 'premium experience, revolusioner, magic',
      createdAt: ts, updatedAt: ts,
    }],
    briefs: [],
    drafts: [{
      id: uid(), projectId: pid, briefId: null, format: 'sosmed', title: 'DEMO caption peluncuran kopi',
      content: 'Pagi kamu sering dimulai dengan drama? Kopi sachet terakhir habis, diskonnya baru minggu depan.\n\nTenang. Biji arabika kami sekarang bisa dipesan kemasan kecil dulu, cukup buat seminggu pagi yang lebih waras.\n\nLink di bio. Cerita pagimu gimana hari ini?',
      versions: [], createdAt: ts, updatedAt: ts,
    }],
    research: [{
      id: uid(), projectId: pid, kind: 'comment', title: 'DEMO suara audiens dari komentar TikTok',
      url: '', content: 'Contoh isi catatan: "kopi luar mahal, di rumah rasanya beda" dan "yang penting tidak ngantuk pas standup". Ganti dengan tempelan komentar aslimu.',
      createdAt: ts,
    }],
    slang: [
      { id: uid(), term: 'spill', meaning: 'Bocorkan detail yang ditunggu audiens', exampleGood: 'Spill dong racikan kopi pagimu.', exampleBad: 'Kami akan men-spill produk premium experience kami.', platform: 'TikTok, Threads', expiresAt: '', createdAt: ts },
      { id: uid(), term: 'mendang-mending', meaning: 'Perbandingan murah lawan mahal yang dilebay lebaykan netizen', exampleGood: 'Skip mendang-mending, langsung seduh.', exampleBad: '', platform: 'Umum', expiresAt: '', createdAt: ts },
      { id: uid(), term: 'boncos', meaning: 'Uang habis, sering untuk kopi atau gadget', exampleGood: 'Dompet boncos gara gara kopi tiap hari di luar.', exampleBad: '', platform: 'TikTok', expiresAt: '', createdAt: ts },
    ],
    swipe: [{
      id: uid(), projectId: null, format: 'ooh', text: 'Ngantuk. Seduh. Berangkat.',
      whyItWorks: 'Tiga kata kerja berurutan, ritme pendek, terbaca sekilas dari jauh.', metric: 'Contoh demo', createdAt: ts,
    }],
    chats: [],
    aiRuns: [],
  };
}

const NEEDS = {
  'ig-organic': { label: 'Instagram Organic', group: 'Organic (ORG)', format: 'sosmed', channel: 'Instagram' },
  'tiktok-organic': { label: 'TikTok Organic', group: 'Organic (ORG)', format: 'sosmed', channel: 'TikTok' },
  'threads-organic': { label: 'Threads / X Organic', group: 'Organic (ORG)', format: 'sosmed', channel: 'Threads' },
  'linkedin-organic': { label: 'LinkedIn Organic', group: 'Organic (ORG)', format: 'sosmed', channel: 'LinkedIn' },
  'facebook-organic': { label: 'Facebook Organic', group: 'Organic (ORG)', format: 'sosmed', channel: 'Facebook' },
  'meta-ads': { label: 'Meta Ads (IG & FB Ads)', group: 'Paid Ads (ADS)', format: 'meta-ads', channel: 'Meta Ads' },
  'google-ads': { label: 'Google Ads', group: 'Paid Ads (ADS)', format: 'google-ads', channel: 'Google Ads' },
  'vo-short': { label: 'Script VO TikTok / Reels / Shorts', group: 'Video & VO', format: 'vo', channel: 'Short video' },
  'vo-video': { label: 'Script VO Video (CTC)', group: 'Video & VO', format: 'vo', channel: 'Video' },
  'landing': { label: 'Landing Page', group: 'Website', format: 'landing', channel: 'Website' },
  'website-copy': { label: 'Website Copy', group: 'Website', format: 'landing', channel: 'Website' },
  'seo-blog': { label: 'Blog SEO / GEO', group: 'Editorial', format: 'seo', channel: 'Blog' },
  'ooh': { label: 'OOH / Billboard', group: 'Collateral & Cetak', format: 'ooh', channel: 'OOH' },
  'print': { label: 'Cetak (flyer, brosur, banner)', group: 'Collateral & Cetak', format: 'ooh', channel: 'Cetak' },
  'email': { label: 'Email Marketing', group: 'Editorial', format: 'email', channel: 'Email' },
  'custom': { label: 'Custom', group: 'Lainnya', format: 'bebas', channel: 'Umum' },
};

function demoBriefsFor(pid) {
  const mk = (o) => ({ id: uid(), projectId: pid, status: 'active', period: '', deadline: '', ...o, createdAt: now(), updatedAt: now() });
  return [
    mk({ need: 'ig-organic', title: 'BRIEF ORG INSTAGRAM KOPI', channel: 'Instagram', goal: 'Peluncuran biji kopi kemasan kecil untuk penyeduh rumahan lewat konten organik.', audienceSegment: 'Pekerja remote yang bikin kopi sendiri di pagi hari.', angle: 'Pagi yang kacau sebagai momen relatable, solusi kecil yang waras.', mustInclude: 'CTA simpan postingan dan klik link di bio.', avoid: 'Kata premium experience dan superlatif tanpa bukti.', cta: 'Pesan kemasan 200g lewat link di bio.' }),
    mk({ need: 'meta-ads', title: 'BRIEF ADS META KOPI', channel: 'Meta Ads', goal: 'Uji 3 angle iklan untuk kemasan 200g dengan budget kecil.', audienceSegment: 'Minum kopi harian, sensitif harga kopi luar.', angle: 'Bandingkan biaya kopi luar per bulan dengan seduh di rumah.', mustInclude: 'Harga jelas di primary text, tanpa klaim absolut.', avoid: 'Klaim sebelum sesudah dan kata terbaik.', cta: 'Pesan sekarang.' }),
    mk({ need: 'google-ads', title: 'BRIEF ADS GOOGLE KOPI', channel: 'Google Search', goal: 'Tangkap intent pencarian biji kopi rumahan.', audienceSegment: 'Pencari biji kopi arabika kemasan kecil.', angle: 'Manfaat praktis dan varian sangrai.', mustInclude: '15 headline fokus manfaat, CTA, dan kata kunci.', avoid: 'Klaim nomor satu tanpa bukti.', cta: 'Beli biji kopi 200g.' }),
    mk({ need: 'vo-short', title: 'VIDEO VO ORG KOPI', channel: 'TikTok dan Reels', goal: 'Script VO 30 detik untuk video pagi hari di rumah.', audienceSegment: 'Penonton short video yang kerja remote.', angle: 'Hook pagi kacau di 3 detik pertama.', mustInclude: 'Estimasi durasi dan arahan intonasi.', avoid: 'Kalimat panjang yang sulit diucapkan.', cta: 'Cek link di bio.' }),
    mk({ need: 'ooh', title: 'FLYER KOPI', channel: 'Flyer cetak', goal: 'Flyer akuarium kecil di warung kopi mitra.', audienceSegment: 'Pelanggan warung kopi mitra.', angle: 'Tiga kata kerja pendek.', mustInclude: 'QR code dan harga kemasan.', avoid: 'Paragraf panjang.', cta: 'Pesan lewat QR code.' }),
  ];
}

/* ---------------- AI prompt building ---------------- */
const PERSONA = `Kamu adalah partner riset dan sparring partner untuk seorang copywriter manusia profesional (Indonesia dan Inggris).
Prinsip kerja:
- Tugasmu membantu dan mempertajam, bukan mengambil alih suara penulis. Hasil akhir selalu akan diedit manusia.
- Jangan mengarang klaim produk, angka, testimoni, penghargaan, atau fakta. Jika informasi tidak ada di konteks, tulis [ASUMSI: ...] dan lanjutkan.
- Hindari AI tells: frasa klise seperti delve, tapestry, unlock, elevate, di era digital yang serba cepat, tidak hanya X tapi juga Y. Jaga ritme kalimat tetap bervariasi, tanda seru seperlunya, emoji seperlunya.
- Jangan memakai karakter em dash atau en dash dalam output. Gunakan koma, titik dua, kurung, atau pisahkan menjadi kalimat baru.
- Tulis dalam bahasa yang diminta konteks (default Bahasa Indonesia natural, bukan terjemahan mesin). Sesuaikan register dengan platform dan brand voice yang diberikan.
- Hormati kamus slang dan brand voice yang disertakan: pakai slang hanya bila terasa natural untuk brand ini. Slang yang sudah lewat tanggalnya jangan dipaksakan.
- Berikan variasi yang benar benar berbeda sudutnya, bukan parafrase kosmetik. Jelaskan alasan pilihan hanya bila tugas memintanya.`;

const FORMAT_SPECS = {
  vo: `Format: SCRIPT VOICE OVER.
- Hook kuat di 3 detik pertama (kalimat pembuka yang bisa diucapkan, bukan judul artikel).
- Tulis script yang enak diucapkan: kalimat pendek, tanda napas [jeda], arahan intonasi seperlunya dalam kurung.
- Beri estimasi durasi (kata per menit sekitar 140) dan jumlah kata.
- Tutup dengan CTA yang jelas. Sertakan 2 alternatif hook pembuka.`,
  seo: `Format: ARTIKEL BLOG SEO/GEO.
- Mulai dengan answer-first: 40 sampai 60 kata yang langsung menjawab intent utama (mudah dikutip AI Overviews dan ChatGPT).
- Struktur heading H2/H3 logis, kalimat faktual dan bisa diverifikasi, FAQ di akhir (3 sampai 5 pertanyaan nyata dari audiens).
- Jangan mengarang statistik; bila perlu data, tandai [PERLU DATA: ...]. Sarankan anchor tautan internal sebagai [LINK-INTERNAL: topik].`,
  landing: `Format: COPY LANDING PAGE/WEBSITE.
- Urutan: hero (headline janji utama, subheadline, CTA), pain point, solusi dan manfaat (bukan fitur mentah), bukti hanya bila ada di konteks, penawaran, penanganan keberatan, CTA akhir.
- Headline harus spesifik; tawarkan 3 alternatif headline dengan sudut berbeda plus alasannya singkat.`,
  ooh: `Format: OOH / BILLBOARD / CETAK.
- Headline 3 sampai 7 kata, terbaca dalam waktu singkat dari jauh. Ritme dan bunyi penting.
- Berikan 10 variasi headline yang sangat berbeda sudutnya, plus 3 rekomendasi terkuat dengan alasan 1 kalimat.
- Body copy maksimal sekitar 10 kata. CTA singkat (kata kerja plus tujuan).`,
  sosmed: `Format: KONTEN ORGANIK MEDIA SOSIAL.
- Buat varian per platform yang diminta di instruksi: TikTok (hook 3 detik plus script atau caption), Instagram (hook caption, isi, CTA komentar, save, share), Facebook, LinkedIn (profesional tapi tetap manusiawi), Threads dan X (singkat, conversational).
- Ikuti tren dan slang hanya bila relevan dan natural; jangan memaksakan meme yang sudah basi.`,
  'google-ads': `Format: GOOGLE ADS (Responsive Search Ads).
- 15 headline, masing masing maksimal 30 karakter (tuliskan hitungan karakternya).
- 4 deskripsi, masing masing maksimal 90 karakter.
- Headline harus beragam maksud: manfaat, fitur, CTA, pertanyaan, bukti sosial bila ada di konteks. Hindari klaim absolut seperti terbaik atau nomor 1 kecuali ada di fakta produk.`,
  'meta-ads': `Format: META ADS (Facebook dan Instagram Ads).
- Berikan 3 angle iklan yang berbeda. Untuk tiap angle: Primary Text (hook 2 baris pertama menentukan), Headline, Description, CTA button yang disarankan.
- Patuhi kebijakan iklan secara umum: hindari personalisasi terlarang, klaim sebelum sesudah yang menyesatkan, dan huruf kapital berlebihan di teks utama.`,
  email: `Format: EMAIL MARKETING.
- Subject line 3 alternatif (usahakan 41 karakter atau kurang), preheader, isi singkat satu ide per email, satu CTA jelas. Versi untuk urutan drip atau onboarding bila diminta.`,
};

const TASK_INSTRUCTIONS = {
  'research-synthesis': `Tugas: SINTESIS RISET.
Dari catatan riset, komentar audiens, dan tren yang diberikan, ekstrak:
1) Pain point dan keinginan audiens dengan kata kata mereka sendiri (kutipan singkat).
2) Kosakata gaul dan istilah yang sedang dipakai audiens terkait topik ini.
3) 8 kandidat angle berbeda, masing masing dengan contoh hook 1 kalimat.
4) Risiko: slang atau tren yang sudah basi atau cringe bila dipakai brand.
Jangan langsung menulis copy final; ini bahan baku ide untuk penulis.`,
  angle: `Tugas: ANGLE FINDER.
Hasilkan 10 angle berbeda dari brief dan voice of customer ini. Tiap angle: nama angle, insight audiens di baliknya, contoh hook, format yang paling cocok. Urutkan dari paling kuat.`,
  draft: `Tugas: DRAFT AWAL (first layer).
Tulis draft kasar yang bagus sebagai titik awal. Penulis akan menulis ulang berkali kali. Utamakan kerangka kuat dan ide segar atas kesempurnaan kalimat. Boleh beri 2 sampai 3 opsi arah bila formatnya pendek (headline atau hook).`,
  develop: `Tugas: KEMBANGKAN / TULIS ULANG.
Tulis ulang dan kembangkan teks yang diberikan sesuai instruksi penulis. Pertahankan ide inti penulis; perkuat struktur, ritme, dan kejelasan. Jangan mengganti sudut pandang seenaknya kecuali diminta.`,
  humanize: `Tugas: HUMANIZE / ANTI-SLOP.
Tulis ulang teks agar terdengar ditulis manusia asli dalam konteks brand ini: pecah ritme yang seragam, buang frasa klise AI dan kata pengisi, variasikan panjang kalimat, pertahankan makna dan fakta persis. Setelah teks hasil rewrite, beri daftar singkat perubahan utama (maksimal 6 poin).`,
  critique: `Tugas: KRITIK EDITORIAL (langsung dan membangun).
Nilai teks dari sudut: kejelasan pesan, kekuatan hook, terlalu generik atau tidak, risiko cringe (slang dipaksakan), kesesuaian platform dan batas format, klaim berisiko. Beri skor keseluruhan per 10, poin revisi terpenting, lalu contoh perbaikan untuk 2 sampai 3 bagian terlemah. Tugasmu mengkritik, bukan menulis ulang semuanya.`,
  compliance: `Tugas: CEK KEPATUHAN DAN RISIKO KLAIM.
Periksa teks terhadap risiko: klaim absolut tanpa bukti, janji hasil yang menyesatkan, bahasa pribadi terlarang di iklan, superlatif, kata yang bisa memicu penolakan platform (Meta dan Google), dan nada yang menyinggung. Untuk tiap temuan: kutip teksnya, jelaskan risikonya, beri alternatif yang aman. Bila tidak ada temuan, nyatakan jelas.`,
  chat: `Tugas: CHAT.
Jawab sebagai sparring partner copywriting dalam percakapan ini. Gunakan konteks proyek dan brief aktif (bila ada) serta riwayat chat. Jawaban ringkas dan langsung membantu, kecuali penulis meminta tulisan panjang. Jangan mengarang fakta produk.`,
};

const truncate = (s, n) => { s = String(s || ''); return s.length > n ? s.slice(0, n) + '\n...[dipotong]' : s; };

/* env: { store, saveStore, backup, logInfo, logWarn, logError, runAI, modelFor, maskedSettings, defaultModels, fetchGoogleTrendsID, fetchWebSearch, fetchPageText } */
function createApp(env) {
  const { store, saveStore, backup, logInfo, logWarn, logError, runAI, modelFor, maskedSettings,
    fetchGoogleTrendsID, fetchWebSearch, fetchPageText } = env;
  const DEFAULT_MODELS = env.defaultModels;

function migrate() {
  let changed = false;
  if (!Array.isArray(store.briefs)) { store.briefs = []; changed = true; }
  if (!Array.isArray(store.chats)) { store.chats = []; changed = true; }
  if (!store.version || store.version < 2) { store.version = 2; changed = true; }
  const cleanDash = (s) => String(s || '').replace(/—/g, ', ').replace(/–/g, '-');
  for (const p of store.projects) {
    for (const k of ['audience', 'productFacts', 'brandVoice', 'brief', 'niche']) {
      if (p[k] && /[—–]/.test(p[k])) { p[k] = cleanDash(p[k]); changed = true; }
    }
    if (p.name && p.name.startsWith('Contoh:')) { p.name = 'DEMO · Kopi Nusantara'; changed = true; }
    if (p.brief && !store.briefs.some(b => b.projectId === p.id && b.title === 'Brief umum (hasil migrasi)')) {
      store.briefs.push({ id: uid(), projectId: p.id, need: 'custom', channel: 'Umum', title: 'Brief umum (hasil migrasi)', goal: p.brief, audienceSegment: '', angle: '', mustInclude: '', avoid: '', cta: '', period: '', deadline: '', status: 'active', createdAt: now(), updatedAt: now() });
      changed = true;
    }
  }
  for (const coll of ['drafts', 'research', 'briefs']) {
    for (const item of store[coll] || []) {
      for (const k of ['content', 'goal', 'angle', 'mustInclude', 'avoid', 'audienceSegment']) {
        if (item[k] && /[—–]/.test(item[k])) { item[k] = cleanDash(item[k]); changed = true; }
      }
    }
  }
  const demo = store.projects.find(p => p.name && p.name.startsWith('DEMO'));
  const demoSeeded = demo && store.briefs.some(b => b.projectId === demo.id && b.title.startsWith('BRIEF ORG INSTAGRAM'));
  if (demo) {
    // Brief migrasi umum pada proyek demo selalu digantikan brief demo per kebutuhan.
    const before = store.briefs.length;
    store.briefs = store.briefs.filter(b => !(b.projectId === demo.id && b.title === 'Brief umum (hasil migrasi)'));
    if (store.briefs.length !== before) changed = true;
    if (demo.brief) { demo.brief = ''; changed = true; }
  }
  if (demo && !demoSeeded) {
    const created = demoBriefsFor(demo.id);
    store.briefs.push(...created); changed = true;
    const ig = created.find(b => b.need === 'ig-organic');
    const d0 = store.drafts.find(d => d.projectId === demo.id);
    if (d0 && !d0.briefId) { d0.briefId = ig.id; changed = true; }
    const extraDrafts = [
      { id: uid(), projectId: demo.id, briefId: created.find(b => b.need === 'meta-ads').id, format: 'meta-ads', title: 'DEMO Meta Ads kopi rumahan', content: 'Kopi luar tiap pagi bisa habis ratusan ribu sebulan.\n\nBiji arabika 200g untuk diseduh di rumah. Sangrai skala kecil, cukup buat seminggu pagi yang lebih waras.\nHeadline: Seduh sendiri, pagi lebih waras.\nCTA: Pesan sekarang.', versions: [], createdAt: now(), updatedAt: now() },
      { id: uid(), projectId: demo.id, briefId: created.find(b => b.need === 'vo-short').id, format: 'vo', title: 'DEMO script VO 30 detik', content: '[Hook 0-3 detik] Pagi kamu dimulai dengan drama kopi habis?\n\n[normal] Biji arabika dua ratus gram ini buat kamu yang seduh kopi sendiri di rumah. Cukup buat seminggu pagi yang lebih waras.\n\n[jeda] Klik link di bio, pesan kemasan kecilnya dulu.', versions: [], createdAt: now(), updatedAt: now() },
    ];
    for (const d of extraDrafts) if (!store.drafts.some(x => x.title === d.title)) { store.drafts.push(d); changed = true; }
    if (!store.chats.some(c => c.projectId === demo.id)) {
      store.chats.push({ id: uid(), projectId: demo.id, briefId: ig.id, title: 'DEMO chat: bedah angle peluncuran', createdAt: now(), updatedAt: now(), messages: [
        { role: 'user', content: 'Angle apa yang paling kuat untuk peluncuran biji kopi rumahan ini?', ts: now(), engine: '' },
        { role: 'assistant', content: 'Dari riset proyek ini, angle pagi kacau paling kuat karena bahasanya persis komentar audiens: kopi luar mahal dan kebutuhan tidak ngantuk saat standup. Mulai dari momen itu, lalu tawarkan kemasan kecil sebagai langkah pertama yang ringan. Ini contoh chat demo, ganti dengan obrolan aslimu.', ts: now(), engine: 'demo' },
      ] });
      changed = true;
    }
  }
  if (changed) { saveStore(); logInfo('store.migrated', 'Migrasi v2 dan data demo selesai.'); }
}
  for (const k of COLLS) if (!Array.isArray(store[k])) store[k] = [];
  migrate();

const findProject = (id) => store.projects.find(p => p.id === id);
const findBrief = (id) => id ? store.briefs.find(b => b.id === id) : null;

function briefBlock(b) {
  if (!b) return [];
  const lines = [`=== BRIEF AKTIF (kebutuhan spesifik ini yang dikerjakan) ===`,
    `Jenis kebutuhan: ${(NEEDS[b.need] || {}).label || b.need} | Channel: ${b.channel || '-'}`];
  if (b.title) lines.push(`Judul brief: ${b.title}`);
  if (b.goal) lines.push(`Goal:\n${truncate(b.goal, 2000)}`);
  if (b.audienceSegment) lines.push(`Segmen audiens brief ini:\n${truncate(b.audienceSegment, 1200)}`);
  if (b.angle) lines.push(`Angle utama brief ini:\n${truncate(b.angle, 1500)}`);
  if (b.mustInclude) lines.push(`Wajib ada:\n${truncate(b.mustInclude, 1500)}`);
  if (b.avoid) lines.push(`Hindari (brief ini):\n${truncate(b.avoid, 1000)}`);
  if (b.cta) lines.push(`CTA yang diinginkan: ${b.cta}`);
  if (b.period) lines.push(`Periode brief: ${b.period}`);
  lines.push('');
  return lines;
}

function buildPrompt({ project, brief, task, format, instruction, inputText }) {
  const parts = [PERSONA, ''];
  if (project) {
    parts.push('=== KONTEKS BRAND / PROYEK (berlaku umum) ===');
    if (project.name) parts.push(`Proyek/Brand: ${project.name}${project.client ? ' (Klien: ' + project.client + ')' : ''}`);
    if (project.niche) parts.push(`Niche: ${project.niche}`);
    if (project.language) parts.push(`Bahasa utama: ${project.language === 'id' ? 'Bahasa Indonesia' : project.language === 'en' ? 'English' : 'Indonesia dan Inggris (pilih per permintaan)'}`);
    if (project.platforms && project.platforms.length) parts.push(`Platform umum: ${project.platforms.join(', ')}`);
    if (project.audience) parts.push(`Audiens brand:\n${truncate(project.audience, 2000)}`);
    if (project.productFacts) parts.push(`Fakta produk (satu satunya sumber klaim yang boleh dipakai):\n${truncate(project.productFacts, 3000)}`);
    if (project.brandVoice) parts.push(`Brand voice (wajib diikuti):\n${truncate(project.brandVoice, 2000)}`);
    if (project.avoidWords) parts.push(`Kata atau frasa yang harus dihindari di semua tugas proyek ini: ${project.avoidWords}`);
    parts.push('');
  }
  parts.push(...briefBlock(brief));
  const slangAktif = store.slang.filter(s => !s.expiresAt || s.expiresAt >= todayStr());
  if (slangAktif.length) {
    parts.push('=== KAMUS SLANG DAN BAHASA AUDIENS (referensi konteks, pakai bila natural) ===');
    slangAktif.slice(0, 30).forEach(s => parts.push(`- "${s.term}": ${s.meaning}${s.exampleBad ? ` | Jangan seperti: ${s.exampleBad}` : ''}`));
    parts.push('');
  }
  if (project) {
    const riset = store.research.filter(r => r.projectId === project.id).slice(-10);
    if (riset.length) {
      parts.push('=== CATATAN RISET DAN SUARA AUDIENS PROYEK INI ===');
      riset.slice().reverse().forEach(r => parts.push(`[${r.kind}] ${r.title}\n${truncate(r.content, 1200)}`));
      parts.push('');
    }
    const swipe = store.swipe.filter(s => !s.projectId || s.projectId === project.id)
      .filter(s => !format || s.format === format || s.format === 'semua').slice(0, 5);
    if (swipe.length) {
      parts.push('=== SWIPE FILE: contoh copy milik penulis yang terbukti bagus (tiru ritme dan psikologi nya, jangan menjiplak teksnya) ===');
      swipe.forEach(s => parts.push(`(${s.format}) "${truncate(s.text, 400)}" - kenapa bagus: ${s.whyItWorks || '-'}`));
      parts.push('');
    }
  }
  const effFormat = format || (brief && NEEDS[brief.need] ? NEEDS[brief.need].format : '');
  if (effFormat && FORMAT_SPECS[effFormat]) parts.push('=== SPESIFIKASI FORMAT ===', FORMAT_SPECS[effFormat], '');
  parts.push('=== TUGAS ===', TASK_INSTRUCTIONS[task] || TASK_INSTRUCTIONS.draft);
  if (instruction) parts.push(`Instruksi tambahan penulis: ${instruction}`);
  if (inputText) parts.push('', '=== TEKS ATAU BAHAN DARI PENULIS ===', truncate(inputText, 12000));
  parts.push('', 'Kerjakan sekarang. Tulis dalam bahasa yang sesuai konteks proyek.');
  let prompt = parts.join('\n');
  if (prompt.length > 26000) prompt = prompt.slice(0, 26000) + '\n...[konteks dipotong otomatis]';
  return prompt;
}

function buildChatPrompt({ project, brief, messages, newUserText }) {
  const parts = [PERSONA, '', TASK_INSTRUCTIONS.chat, ''];
  if (project) {
    parts.push(`Proyek: ${project.name}${project.client ? ' (Klien: ' + project.client + ')' : ''}`);
    if (project.audience) parts.push(`Audiens:\n${truncate(project.audience, 1500)}`);
    if (project.productFacts) parts.push(`Fakta produk:\n${truncate(project.productFacts, 2500)}`);
    if (project.brandVoice) parts.push(`Brand voice:\n${truncate(project.brandVoice, 1500)}`);
    if (project.avoidWords) parts.push(`Hindari kata: ${project.avoidWords}`);
    parts.push('');
  }
  parts.push(...briefBlock(brief));
  const history = (messages || []).slice(-12);
  if (history.length) {
    parts.push('=== RIWAYAT CHAT ===');
    history.forEach(m => parts.push(`${m.role === 'user' ? 'Penulis' : 'AI'}: ${truncate(m.content, 2500)}`));
    parts.push('');
  }
  parts.push(`Penulis: ${newUserText}`);
  let prompt = parts.join('\n');
  if (prompt.length > 26000) prompt = prompt.slice(0, 26000);
  return prompt;
}

  async function handle(method, pathname, body) {
  const seg = pathname.split('/').filter(Boolean);
  const reply = (code, data) => ({ code, data });
  body = body || {};

  if (seg[1] === 'state' && method === 'GET') {
    return reply(200, { ...store, needs: NEEDS, settings: maskedSettings(), defaultModels: DEFAULT_MODELS });
  }


  if (seg[1] === 'projects') {
    if (method === 'POST') {
      const b = body;
      const p = { id: uid(), name: b.name || 'Proyek tanpa nama', client: b.client || '', niche: b.niche || '',
        language: b.language || 'id', platforms: Array.isArray(b.platforms) ? b.platforms : [],
        audience: b.audience || '', productFacts: b.productFacts || '', brief: '',
        brandVoice: b.brandVoice || '', avoidWords: b.avoidWords || '', createdAt: now(), updatedAt: now() };
      store.projects.push(p); saveStore();
      logInfo('project.created', { id: p.id, name: p.name });
      return reply(200, { ok: true, project: p });
    }
    const p = findProject(seg[2]);
    if (!p) { return reply(404, { error: 'Proyek tidak ditemukan' }); }
    if (method === 'PUT') {
      const b = body;
      for (const k of ['name', 'client', 'niche', 'language', 'audience', 'productFacts', 'brandVoice', 'avoidWords'])
        if (k in b) p[k] = String(b[k] ?? '');
      if (Array.isArray(b.platforms)) p.platforms = b.platforms;
      p.updatedAt = now(); saveStore();
      logInfo('project.updated', { id: p.id, fields: Object.keys(b) });
      return reply(200, { ok: true, project: p });
    }
    if (method === 'DELETE') {
      store.projects = store.projects.filter(x => x.id !== p.id);
      store.drafts = store.drafts.filter(d => d.projectId !== p.id);
      store.research = store.research.filter(r => r.projectId !== p.id);
      store.briefs = store.briefs.filter(b => b.projectId !== p.id);
      store.chats = store.chats.filter(c => c.projectId !== p.id);
      store.swipe = store.swipe.filter(s => s.projectId !== p.id);
      store.aiRuns = store.aiRuns.filter(r => r.projectId !== p.id);
      saveStore();
      logInfo('project.deleted', { id: p.id, name: p.name });
      return reply(200, { ok: true });
    }
  }

  if (seg[1] === 'briefs') {
    if (method === 'POST') {
      const b = body;
      if (!findProject(b.projectId)) return reply(404, { error: 'Proyek brief tidak ditemukan' });
      const br = { id: uid(), projectId: b.projectId, need: NEEDS[b.need] ? b.need : 'custom',
        channel: String(b.channel || ''), title: String(b.title || 'Brief tanpa judul'), goal: String(b.goal || ''),
        audienceSegment: String(b.audienceSegment || ''), angle: String(b.angle || ''), mustInclude: String(b.mustInclude || ''),
        avoid: String(b.avoid || ''), cta: String(b.cta || ''), period: String(b.period || ''), deadline: String(b.deadline || ''),
        status: String(b.status || 'active'), createdAt: now(), updatedAt: now() };
      store.briefs.push(br); saveStore();
      logInfo('brief.created', { id: br.id, projectId: br.projectId, need: br.need, title: br.title });
      return reply(200, { ok: true, brief: br });
    }
    const br = findBrief(seg[2]);
    if (!br) return reply(404, { error: 'Brief tidak ditemukan' });
    if (method === 'PUT') {
      const b = body;
      for (const k of ['need', 'channel', 'title', 'goal', 'audienceSegment', 'angle', 'mustInclude', 'avoid', 'cta', 'period', 'deadline', 'status'])
        if (k in b) br[k] = String(b[k] ?? '');
      if (!NEEDS[br.need]) br.need = 'custom';
      br.updatedAt = now(); saveStore();
      logInfo('brief.updated', { id: br.id, fields: Object.keys(b) });
      return reply(200, { ok: true, brief: br });
    }
    if (method === 'DELETE') {
      store.briefs = store.briefs.filter(x => x.id !== br.id);
      store.drafts.forEach(d => { if (d.briefId === br.id) d.briefId = null; });
      store.chats.forEach(c => { if (c.briefId === br.id) c.briefId = null; });
      saveStore();
      logInfo('brief.deleted', { id: br.id, title: br.title });
      return reply(200, { ok: true });
    }
  }

  if (seg[1] === 'drafts') {
    if (method === 'POST') {
      const b = body;
      const d = { id: uid(), projectId: b.projectId || null, briefId: b.briefId || null, format: b.format || 'sosmed',
        title: b.title || 'Draft tanpa judul', content: b.content || '', versions: [],
        createdAt: now(), updatedAt: now() };
      store.drafts.push(d); saveStore();
      logInfo('draft.created', { id: d.id, projectId: d.projectId, format: d.format });
      return reply(200, { ok: true, draft: d });
    }
    const d = store.drafts.find(x => x.id === seg[2]);
    if (!d) return reply(404, { error: 'Draft tidak ditemukan' });
    if (method === 'PUT') {
      const b = body;
      if ('title' in b) d.title = String(b.title);
      if ('format' in b) d.format = String(b.format);
      if ('projectId' in b) d.projectId = b.projectId || null;
      if ('briefId' in b) d.briefId = b.briefId || null;
      if ('content' in b) d.content = String(b.content);
      if (b.pushVersion) d.versions.push({ content: d.content, note: String(b.pushVersion.note || ''), source: String(b.pushVersion.source || ''), ts: now() });
      d.updatedAt = now(); saveStore();
      logInfo('draft.updated', { id: d.id, pushVersion: !!b.pushVersion, chars: d.content.length });
      return reply(200, { ok: true, draft: d });
    }
    if (method === 'DELETE') {
      store.drafts = store.drafts.filter(x => x.id !== d.id); saveStore();
      logInfo('draft.deleted', { id: d.id });
      return reply(200, { ok: true });
    }
  }

  if (seg[1] === 'research') {
    if (method === 'POST') {
      const b = body;
      const r = { id: uid(), projectId: b.projectId || null, kind: b.kind || 'note',
        title: b.title || 'Catatan', url: b.url || '', content: b.content || '', createdAt: now() };
      store.research.push(r); saveStore();
      logInfo('research.created', { id: r.id, kind: r.kind });
      return reply(200, { ok: true, research: r });
    }
    if (method === 'DELETE') {
      store.research = store.research.filter(x => x.id !== seg[2]); saveStore();
      logInfo('research.deleted', { id: seg[2] });
      return reply(200, { ok: true });
    }
  }

  if (seg[1] === 'slang') {
    if (method === 'POST') {
      const b = body;
      const s = { id: uid(), term: b.term || '', meaning: b.meaning || '', exampleGood: b.exampleGood || '',
        exampleBad: b.exampleBad || '', platform: b.platform || '', expiresAt: b.expiresAt || '', createdAt: now() };
      store.slang.push(s); saveStore();
      logInfo('slang.created', { term: s.term });
      return reply(200, { ok: true, slang: s });
    }
    if (method === 'PUT') {
      const s = store.slang.find(x => x.id === seg[2]); if (!s) return reply(404, { error: 'Tidak ditemukan' });
      const b = body;
      for (const k of ['term', 'meaning', 'exampleGood', 'exampleBad', 'platform', 'expiresAt']) if (k in b) s[k] = String(b[k] ?? '');
      saveStore(); logInfo('slang.updated', { id: s.id });
      return reply(200, { ok: true, slang: s });
    }
    if (method === 'DELETE') {
      store.slang = store.slang.filter(x => x.id !== seg[2]); saveStore();
      logInfo('slang.deleted', { id: seg[2] });
      return reply(200, { ok: true });
    }
  }

  if (seg[1] === 'swipe') {
    if (method === 'POST') {
      const b = body;
      const s = { id: uid(), projectId: b.projectId || null, format: b.format || 'semua', text: b.text || '',
        whyItWorks: b.whyItWorks || '', metric: b.metric || '', createdAt: now() };
      store.swipe.push(s); saveStore();
      logInfo('swipe.created', { id: s.id, format: s.format });
      return reply(200, { ok: true, swipe: s });
    }
    if (method === 'DELETE') {
      store.swipe = store.swipe.filter(x => x.id !== seg[2]); saveStore();
      logInfo('swipe.deleted', { id: seg[2] });
      return reply(200, { ok: true });
    }
  }

  if (seg[1] === 'chats') {
    if (method === 'POST') {
      const b = body;
      const c = { id: uid(), projectId: b.projectId || null, briefId: b.briefId || null,
        title: b.title || 'Chat tanpa judul', messages: [], createdAt: now(), updatedAt: now() };
      if (!c.title || c.title === 'Chat tanpa judul') c.title = 'Chat ' + new Date().toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      store.chats.push(c); saveStore();
      logInfo('chat.created', { id: c.id, projectId: c.projectId });
      return reply(200, { ok: true, chat: c });
    }
    const c = store.chats.find(x => x.id === seg[2]);
    if (!c) return reply(404, { error: 'Chat tidak ditemukan' });
    if (method === 'PUT') {
      const b = body;
      if ('title' in b) c.title = String(b.title);
      if ('briefId' in b) c.briefId = b.briefId || null;
      c.updatedAt = now(); saveStore();
      logInfo('chat.updated', { id: c.id });
      return reply(200, { ok: true, chat: c });
    }
    if (method === 'DELETE') {
      store.chats = store.chats.filter(x => x.id !== c.id); saveStore();
      logInfo('chat.deleted', { id: c.id });
      return reply(200, { ok: true });
    }
  }

  if (seg[1] === 'chat' && seg[2] === 'send' && method === 'POST') {
    const b = body;
    const c = store.chats.find(x => x.id === b.chatId);
    if (!c) return reply(404, { error: 'Chat tidak ditemukan' });
    const userText = String(b.content || '').trim();
    if (!userText) return reply(400, { error: 'Pesan kosong' });
    if (b.engine === 'prompt' || !b.engine) return reply(200, { ok: false, error: 'Chat butuh mesin AI sungguhan. Pilih OpenCode, Claude Code, Codex, Antigravity, atau API di bilah atas, bukan Prompt only.' });
    const project = findProject(c.projectId);
    const brief = findBrief(b.briefId || c.briefId);
    const prompt = buildChatPrompt({ project, brief, messages: c.messages, newUserText: userText });
    const t1 = Date.now();
    logInfo('chat.send_start', { chatId: c.id, engine: b.engine, model: modelFor(b.engine, b.model), chars: userText.length, briefId: brief ? brief.id : null });
    try {
      const output = await runAI(b.engine, b.model, prompt);
      const userMsg = { role: 'user', content: userText, ts: now(), engine: b.engine };
      const aiMsg = { role: 'assistant', content: output, ts: now(), engine: b.engine };
      const cur = store.chats.find(x => x.id === c.id) || c;
      cur.messages.push(userMsg, aiMsg);
      if (cur.messages.length > 200) cur.messages = cur.messages.slice(-200);
      cur.updatedAt = now(); saveStore();
      logInfo('chat.send_ok', { chatId: c.id, engine: b.engine, ms: Date.now() - t1, outputChars: output.length });
      return reply(200, { ok: true, userMessage: userMsg, assistantMessage: aiMsg, chat: cur });
    } catch (e) {
      logError('chat.send_failed', { chatId: c.id, engine: b.engine, ms: Date.now() - t1, error: String(e.message || e).slice(0, 800) });
      return reply(200, { ok: false, error: String(e.message || e).slice(0, 3000) });
    }
  }

  if (seg[1] === 'ai' && seg[2] === 'prompt' && method === 'POST') {
    const b = body;
    const prompt = buildPrompt({ project: findProject(b.projectId), brief: findBrief(b.briefId), task: b.task, format: b.format, instruction: b.instruction, inputText: b.inputText });
    return reply(200, { ok: true, prompt });
  }
  if (seg[1] === 'ai' && seg[2] === 'run' && method === 'POST') {
    const b = body;
    const t1 = Date.now();
    const brief = findBrief(b.briefId);
    const prompt = buildPrompt({ project: findProject(b.projectId), brief, task: b.task, format: b.format, instruction: b.instruction, inputText: b.inputText });
    logInfo('ai.run_start', { engine: b.engine, model: modelFor(b.engine, b.model), task: b.task, format: b.format, projectId: b.projectId, briefId: b.briefId || null, promptChars: prompt.length });
    try {
      const meta = {};
      const output = await runAI(b.engine || 'opencode', b.model, prompt, meta);
      const run = { id: uid(), projectId: b.projectId || null, briefId: b.briefId || null, task: b.task || 'draft', format: b.format || (brief && NEEDS[brief.need] ? NEEDS[brief.need].format : ''),
        engine: b.engine, model: meta.model || modelFor(b.engine, b.model), output: output.slice(0, 60000),
        promptSummary: prompt.slice(0, 600), ms: Date.now() - t1, ts: now() };
      store.aiRuns.push(run); if (store.aiRuns.length > 200) store.aiRuns = store.aiRuns.slice(-200);
      saveStore();
      logInfo('ai.run_ok', { engine: b.engine, ms: run.ms, outputChars: run.output.length, runId: run.id });
      return reply(200, { ok: true, output: run.output, runId: run.id, ms: run.ms, model: run.model });
    } catch (e) {
      logError('ai.run_failed', { engine: b.engine, ms: Date.now() - t1, error: String(e.message || e).slice(0, 800) });
      return reply(200, { ok: false, error: String(e.message || e).slice(0, 3000), prompt });
    }
  }

  if (seg[1] === 'trends' && method === 'POST') {
    const b = body;
    const keyword = String(b.keyword || '').trim();
    const out = { googleTrends: [], searches: [], errors: [] };
    try { out.googleTrends = await fetchGoogleTrendsID(); } catch (e) { out.errors.push('Google Trends: ' + e.message); logWarn('trends.google_failed', e.message); }
    if (keyword) {
      const queries = [
        `${keyword} site:threads.net`, `${keyword} site:tiktok.com`,
        `${keyword} site:x.com`, `${keyword} viral Indonesia hari ini`,
      ];
      for (const q of queries) {
        try { out.searches.push({ query: q, results: await fetchWebSearch(q) }); }
        catch (e) { out.errors.push(`Pencarian "${q}": ${e.message}`); logWarn('trends.search_failed', { q, error: e.message }); }
      }
    }
    if (b.projectId && findProject(b.projectId)) {
      let content = 'Google Trends Indonesia hari ini:\n';
      out.googleTrends.slice(0, 20).forEach(t => { content += `- ${t.title} (${t.traffic})\n`; });
      out.searches.forEach(s => { content += `\nPencarian: ${s.query}\n`; s.results.forEach(r => { content += `- ${r.title} - ${r.url}\n  ${r.snippet}\n`; }); });
      const r = { id: uid(), projectId: b.projectId, kind: 'trend', title: `Briefing tren ${todayStr()}${keyword ? ' - ' + keyword : ''}`,
        url: '', content, createdAt: now() };
      store.research.push(r); saveStore();
      out.savedResearchId = r.id;
      logInfo('trends.saved', { projectId: b.projectId, googleTrends: out.googleTrends.length, searches: out.searches.length });
    }
    return reply(200, { ok: true, ...out });
  }

  if (seg[1] === 'fetch-url' && method === 'POST') {
    const b = body;
    try {
      const { title, text } = await fetchPageText(String(b.url || ''));
      let saved = null;
      if (b.projectId && findProject(b.projectId)) {
        saved = { id: uid(), projectId: b.projectId, kind: 'source', title: title || b.url, url: b.url, content: text, createdAt: now() };
        store.research.push(saved); saveStore();
      }
      logInfo('fetch_url.ok', { url: String(b.url).slice(0, 160), chars: text.length });
      return reply(200, { ok: true, title, text, savedId: saved && saved.id });
    } catch (e) {
      logWarn('fetch_url.failed', { url: String(b.url || '').slice(0, 160), error: e.message });
      return reply(200, { ok: false, error: e.message });
    }
  }

  if (seg[1] === 'export' && method === 'GET') return reply(200, { ok: true, data: store });
  if (seg[1] === 'import' && method === 'POST') {
    const d = body.data;
    if (!validStore(d)) return reply(400, { ok: false, error: 'File bukan cadangan Coopy yang valid.' });
    backup('sebelum-import');
    for (const k of Object.keys(store)) delete store[k];
    Object.assign(store, d); for (const k of COLLS) if (!Array.isArray(store[k])) store[k] = []; migrate(); saveStore();
    logInfo('store.imported', {});
    return reply(200, { ok: true });
  }

  return reply(404, { error: 'Endpoint tidak ditemukan' });
  }
  return { handle };
}

return { createApp, seedStore, validStore, NEEDS, PERSONA };
});
