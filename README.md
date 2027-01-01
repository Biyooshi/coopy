# Coopy (Cooperation Copywriting)

Webapp browser lokal di `http://127.0.0.1:4173` untuk pekerjaan copywriting:
riset tren, brief per kebutuhan, draft dan iterasi, generator multi-format,
dan AI chat. Data tersimpan lokal. AI dipanggil online dari mesin ini
lewat CLI yang sudah login di sini, atau lewat API bila key tersedia.

## Menjalankan

**Linux (utama):** buka **Coopy** dari menu aplikasi atau ikon di Desktop.
Terbuka sebagai aplikasi berjendela sendiri (`coopy-app.py`, WebKitGTK) yang
memuat versi GitHub Pages, sementara server dan AI jalan di laptop. Tanpa
internet, aplikasi memakai halaman dari server lokal. Klik kanan
ikon lalu pilih *Hentikan server Coopy* untuk mematikan. Dari terminal:
`./start.sh`, `./start.sh status`, `./start.sh stop`. Output server dicatat di
`data/logs/server-console.log`. CLI AI dicari di `~/.local/bin` lalu PATH
(termasuk Node nvm).

**Windows:** klik dua kali `start.bat`, atau manual:

```
node server.js
```

Hanya butuh Node.js. Tanpa dependensi npm dan tanpa build step.
Font Poppins dan Inter disertakan lokal di folder `public/fonts`.

## Online lewat GitHub Pages

Alamat: https://biyooshi.github.io/coopy/

GitHub Pages hanya menyajikan tampilan. Ada dua cara pakai:

- **Tersambung ke laptop.** Jalankan Coopy di laptop, lalu `./start.sh pair`.
  Halaman online terbuka dan menyimpan kode pairing di browser itu. Data dan
  mesin AI tetap di laptop. Chrome akan meminta izin akses jaringan lokal:
  pilih Izinkan. Safari tidak mendukung cara ini.
- **Mode browser** (laptop mati atau dari perangkat lain). Data tersimpan di
  browser tersebut, AI lewat API key OpenRouter milikmu atau mode salin
  prompt. Riset web tidak tersedia. Pindahkan data dengan Export dan Import.

## Keamanan

- Server menolak Host dan Origin asing. Akses dari halaman online wajib memakai
  kode pairing (`data/token`). Pengaturan dan API key hanya bisa diubah dari
  laptop.
- Mesin AI dijalankan sebagai penulis teks: tanpa alat, tanpa memori atau
  instruksi pribadi. Antigravity nonaktif secara bawaan karena alatnya tidak
  bisa dimatikan.
- Cadangan otomatis harian ada di `data/backups/`.
- `biyooshi.github.io` berbagi penyimpanan browser antar semua halaman di akun
  itu, jadi jangan menaruh halaman pihak lain di akun tersebut.

## Struktur kerja

- **Projects di sidebar.** Satu proyek adalah satu brand atau klien.
- **Brand context bersama.** Audiens brand, fakta produk, brand voice,
  kata yang dihindari, platform umum, dan bahasa utama.
- **Briefs per kebutuhan.** Satu brief untuk satu kebutuhan dan channel,
  misalnya Instagram organic terpisah dari Meta Ads dan Google Ads.
  Brief dipisah per channel dan bulan. Brief aktif ikut dibaca AI di Chat, Draft Studio, dan Generator.
- **AI Chat.** Halaman chat sendiri per proyek dan per brief, tersimpan lokal.
- **Draft Studio.** Editor dengan versi, diff, estimasi durasi VO, linter lokal,
  dan tugas AI: draft awal, kembangkan, humanize anti-slop, kritik editorial,
  cek kepatuhan dan klaim.
- **Generator.** VO, SEO/GEO, landing page, OOH dan cetak, sosmed organik,
  Google Ads, Meta Ads, email. Batas tiap format tertanam di prompt.
- **Research.** Google Trends Indonesia, pencarian web, bedah URL, suara
  audiens, dan sintesis riset menjadi angle.
- **Knowledge.** Kamus slang dengan tanggal kedaluwarsa dan swipe file.
- **Methodology.** Halaman aturan lengkap dalam bahasa Inggris.
- **History and Logs.** Riwayat output AI dan log aktivitas harian.

## Mesin AI dan model

Pemilih mesin AI ada di bilah atas dengan pill status Online atau Offline.
Model dipilih lewat dropdown. Daftar model OpenCode, Antigravity, dan
OpenRouter dimuat langsung dari CLI yang terpasang di mesin ini.
Claude Code, Codex, OpenAI API, dan Anthropic API memakai daftar preset.

API key diimpor otomatis bila ditemukan di sumber lokal berikut:
database kredensial OpenCode v2 (untuk OpenRouter), file auth Codex
(hanya bila berisi API key asli), pengaturan Claude, dan environment
variables. Login berbasis OAuth atau langganan tetap dipakai lewat CLI,
bukan disalin sebagai API key. Key manual bisa diisi di Pengaturan.
Key hanya disimpan di `data/settings.json` dan tidak dikirim ke browser.

## Logging

Log harian ditulis ke `data/logs/coopy-YYYY-MM-DD.log`. Setiap request API,
pembuatan dan perubahan data, panggilan AI, pengambilan tren, import key,
dan error tercatat dengan timestamp. Log terbaru bisa dilihat di tab
History and Logs.

## Privasi dan prinsip AI

- Server hanya bind ke `127.0.0.1`.
- Prompt AI melarang pengarang klaim, angka, dan testimoni. Hal yang tidak
  ada di fakta produk ditandai sebagai asumsi.
- Istilah slang yang sudah kedaluwarsa tidak dipaksakan ke dalam copy.
- Hasil AI tidak menimpa teks editor. Isi saat ini disimpan sebagai versi
  sebelum hasil AI diterapkan.

## Data demo

Pengguna pertama mendapat proyek `DEMO · Kopi Nusantara` berisi brief per
kebutuhan, contoh draft, slang, swipe file, dan contoh chat. Silakan
dipakai sebagai tur atau dihapus bila sudah paham alurnya.
