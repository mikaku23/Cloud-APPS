# Cloud-in v2.2.1

Cloud-in adalah Personal Cloud berbasis PWA dengan Catatan, Foto/Video, Private Vault, Keuangan, Penyimpanan, Asisten AI, Backup & Restore, Version History, Global Search, dan Offline Sync.

## Upgrade v2.2.1

1. Buat backup database Supabase sebelum migrasi.
2. Jalankan `supabase/migrations/20261206_cloudin_v22.sql` setelah migrasi `20261205_cloudin_v20.sql` pada project Supabase yang sama.
3. Ganti isi repository GitHub dengan folder `aura-cloud` dari paket ini.
4. Push dan deploy ulang di Vercel. Environment Variables yang sudah ada tetap digunakan.
5. Buka aplikasi dan pastikan antrean offline kosong sebelum membersihkan data browser atau menghapus instalasi PWA.

Lihat `docs/UPGRADE-v2.2.1.md` untuk batasan backup, restore, offline sync, dan keamanan.

---

## Dokumentasi v2.2.1

- [Upgrade v2.2.1](docs/UPGRADE-v2.2.1.md)
- [Changelog v2.2.1](docs/CHANGELOG-v2.2.1.md)
- [Migrasi Supabase v2.2](supabase/migrations/20261206_cloudin_v22.sql)
- [Laporan pengujian](TEST-REPORT.md)

## Revisi v1.9.7
- Konfirmasi pemindahan kandidat hasil AI ke Sampah tampil di bagian atas kartu analisis, tidak lagi di modal global di luar kartu.
- Klik Batal menutup panel konfirmasi saja; klik Ya menjalankan pemindahan dan kartu hasil baru ditutup setelah operasi berhasil. Kesalahan ditampilkan di panel agar dapat dicoba ulang.
- Radius sudut seluruh tombol, tautan, kontrol ber-role button, kartu catatan/media/album, dompet/transaksi, dan baris file AI dikunci pada radius aktual saat pointer ditekan/ditahan.
- Cache PWA dinaikkan ke `cloudin-shell-v19` dan URL aset memakai versi `1.9.7`.

## Revisi v1.9.5
- Sidebar mobile memakai area scroll internal untuk seluruh menu hingga Cloud Storage dan akun; scrollbar disembunyikan, gesture vertikal tetap aktif.
- Notifikasi analisis AI memiliki indikator countdown 10 detik saat belum dibuka; membuka kartu menghentikan timer.
- Menutup kartu atau mengetuk area luar menjalankan animasi suction kembali ke titik notifikasi, lalu notifikasi dihapus.
- Cache PWA dinaikkan ke `cloudin-shell-v18`, URL CSS/JS dan ikon memakai versi `1.9.5`.

## Revisi v1.9.4
- Optimasi animasi Liquid Glass: durasi lebih singkat, transform/opacity saja, dan pengurangan blur/backdrop compositing.
- Custom Liquid Select untuk seluruh elemen `<select>` agar daftar opsi konsisten dengan tema Light/Dark, bukan popup bawaan browser.
- Pemulihan gesture long-press + drag pada dock dengan indikator kaca yang mengikuti item saat digeser.
- Menu Pengaturan Keuangan ditambahkan ke Pengaturan Aplikasi.
- Cache PWA dinaikkan ke `cloudin-shell-v17`.

# Cloud-in / Cloud-in — v1.9.1

Versi ini mempertahankan seluruh modul Cloud-in sebelumnya dan menyempurnakan dock, animasi liquid, chat AI mobile, serta notifikasi hasil Smart Cleanup.

## Perubahan v1.9.1
- Ikon aplikasi menggunakan artwork awan liquid yang diberikan pemilik proyek; favicon menggunakan versi lingkaran transparan.
- Dock mobile: Dashboard, Menu, Tambah, Pinned, Lainnya.
- Menu tahan untuk Finance dan AI; penyimpanan berada dalam kelompok Pengelolaan.
- Dashboard menjadi halaman default dan halaman terakhir dipulihkan setelah refresh.
- Bahasa antarmuka Indonesia/English melalui Pengaturan.
- Hasil analisis AI penyimpanan tampil sebagai notifikasi kaca mengambang yang dapat dibuka dan ditutup dengan klik luar.
- Chat AI mobile memakai tinggi adaptif agar kolom pesan dan composer tetap terlihat di atas dock.
- Context menu memperoleh animasi buka/tutup berbasis anchor, dengan dukungan prefers-reduced-motion.

# Cloud-in / Cloud-in 1.8.3 — Personal Cloud

Cloud-in (nama aplikasi: **Cloud-in**) adalah personal cloud berbasis web yang dapat dipasang dari Chrome sebagai PWA. Aplikasi menggabungkan Catatan, Foto & Video, Private Vault, Penyimpanan, Keuangan, dan Asisten AI dalam satu aplikasi responsif.

## Fitur utama

- **Catatan:** auto-save, draft, pinned, lampiran, arsip, sampah, pencarian, dan tampilan grid/daftar.
- **Foto & Video:** album Foto/Video otomatis, album tambahan, upload massal, tumpukan per tanggal dengan maksimal tiga sampul, detail media, pinned, arsip, sampah, serta unduhan ZIP.
- **Private Vault:** enkripsi file dan metadata di browser dengan Web Crypto AES-GCM/PBKDF2; upload Vault terpisah dari upload biasa.
- **Penyimpanan:** pemakaian per kategori, kapasitas tampilan, arsip/sampah, inventory media dan lampiran yang dibaca dengan paginasi, serta Smart Cleanup berbantuan AI dengan pilihan manual sebelum item dipindahkan ke Sampah.
- **Keuangan:** dompet, pemasukan/pengeluaran, transfer, penyesuaian saldo, riwayat, kategori dengan ikon, anggaran, target tabungan, dan laporan harian/mingguan/bulanan/tahunan/rentang kustom.
- **Asisten AI:** DeepSeek melalui OpenRouter, konteks data aplikasi yang dibatasi sesuai pertanyaan, navigasi halaman, analisis keuangan, dan rekomendasi storage. AI tidak melakukan perubahan destruktif atau menyimpan transaksi tanpa tindakan pengguna.
- **Navigasi Liquid Glass:** sidebar dan dock dengan gesture tahan/geser, menu konteks kartu, topbar adaptif, tema terang/gelap, dan PWA.

## Stack

- Frontend: HTML, CSS, JavaScript ES Modules.
- Auth, database, dan file storage: Supabase.
- Hosting/serverless API: Vercel.
- LLM: OpenRouter `deepseek/deepseek-chat` melalui endpoint server-only `api/assistant.js`.
- PWA/offline shell: Web App Manifest dan Service Worker.

## Struktur proyek

```text
aura-cloud/
  api/                    # serverless API: config, Assistant AI, cleanup Cron
  assets/                 # CSS, JavaScript, ikon PWA
  docs/                   # panduan deploy, keamanan, penggunaan, UI
  scripts/                # pemeriksaan otomatis
  supabase/
    schema.sql            # instalasi baru
    migrations/           # upgrade database yang sudah ada
  index.html
  manifest.webmanifest
  sw.js
  vercel.json
```

## Instalasi baru

1. Buat project Supabase.
2. Jalankan `supabase/schema.sql` melalui SQL Editor.
3. Buat satu akun Admin melalui Authentication → Users dan matikan public sign-up.
4. Tambahkan Environment Variables Vercel sesuai tabel di bawah.
5. Import repository ke Vercel dan deploy.
6. Buka domain HTTPS melalui Chrome untuk memasang PWA.

Untuk database produksi yang sudah berisi data, **jangan jalankan ulang `schema.sql`**. Ikuti `docs/DEPLOYMENT.md` dan jalankan hanya migrasi versi yang belum diterapkan.

## Environment Variables Vercel

| Nama | Penggunaan | Sensitivitas |
|---|---|---|
| `SUPABASE_URL` | Supabase Auth/API dan Cron | URL project |
| `SUPABASE_PUBLISHABLE_KEY` | Browser/API config | Publishable; dibatasi RLS |
| `SUPABASE_SECRET_KEY` | Cron server-side | **Secret `sb_secret_...`; server-only** |
| `CRON_SECRET` | Proteksi endpoint Cron | **Server-only** |
| `OPENROUTER_API_KEY` | DeepSeek Assistant | **Server-only** |
| `APP_URL` | HTTP Referer OpenRouter | URL domain, opsional |

Jangan menyimpan `SUPABASE_SECRET_KEY`, `CRON_SECRET`, atau `OPENROUTER_API_KEY` di JavaScript frontend, ZIP publik, atau GitHub. `.env.example` hanya berisi placeholder.

## Perbaikan v1.9.4

- Mengurangi beban animasi Liquid Glass: durasi pendek, animasi berbasis transform/opacity, dan blur kaca diturunkan untuk mengurangi kerja compositing pada perangkat mobile.
- Semua single-select diubah menjadi popup Liquid Select yang mengikuti tema aplikasi; nilai asli tetap tersimpan pada elemen select agar validasi/form dan event change tetap bekerja.
- Memulihkan hold + swipe pada dock dan sidebar mengikuti model v1.8.3. Gesture drag hanya dimulai dari item navigasi (`data-menu`), sehingga long-press pada kartu catatan/media tidak mengganggu navigasi.
- Swipe dapat mendarat di Dashboard, Menu, Tambah, Pinned, dan Lainnya; indikator liquid mengikuti posisi item di dock.
- Pengaturan Keuangan tetap tersedia dari Pengaturan Aplikasi.
- Cache Service Worker dinaikkan ke `cloudin-shell-v17`; URL CSS/JS menggunakan versi `1.9.4`.

## Pemeriksaan lokal

```bash
npm run check:syntax
npm run check
```

Build ini lulus 158 pemeriksaan statis/regresi/sintaks. Tes tersebut tidak menggantikan pengujian langsung pada Supabase, OpenRouter, Vercel, atau perangkat fisik.

## Aura Cloud v2.0.0

Aura Cloud v2.0 menambahkan Backup & Restore Center, Note Version History, Smart Global Search, Offline Note Queue & Smart Sync, Finance Intelligence (transaksi berulang, kalender, hutang/piutang), AI Storage Intelligence (deteksi duplikat SHA-256 di browser), MFA TOTP, perangkat/aktivitas, serta widget Dashboard. Fitur ditambahkan di atas fondasi v1.11 tanpa mengganti project Supabase. Lihat `docs/UPGRADE-v2.0.0.md` untuk migrasi dan batas operasional.

## Dokumentasi

- [Panduan upgrade v2.0.0](docs/UPGRADE-v2.0.0.md)
- [Changelog v2.0.0](docs/CHANGELOG-v2.0.0.md)
- [Panduan deployment](docs/DEPLOYMENT.md)
- [Panduan penggunaan](docs/USER-GUIDE.md)
- [Dokumentasi keamanan](docs/SECURITY.md)
- [Sistem UI](docs/UI-SYSTEM.md)
- [Laporan pengujian](TEST-REPORT.md)


## v1.8.3 — Perbaikan navigasi mobile

- Keuangan dan Asisten AI kini ditangani secara eksplisit oleh router tampilan sehingga panel benar-benar ditampilkan ketika dipilih dari sidebar.
- Keuangan memuat data Supabase lalu merender dashboard setelah pemuatan selesai.
- Asisten AI mempertahankan riwayat chat dan mengarahkan panel chat ke pesan terbaru ketika dibuka.
- Pratinjau perangkat Mobile sekarang tetap menyediakan sidebar sebagai drawer melalui tombol hamburger; menu Keuangan dan AI tidak disembunyikan dari akses mobile.
- Service Worker cache dinaikkan ke `cloudin-shell-v10` agar perbaikan segera terambil setelah deployment.


## Mobile navigation fix v1.8.3

See [docs/MOBILE-NAV-FIX-v1.8.3.md](docs/MOBILE-NAV-FIX-v1.8.3.md) for the mobile Finance/Assistant navigation and PWA cache refresh steps.


## v1.8.3 — Perbaikan runtime Keuangan dan Asisten AI
- Memperbaiki tiga helper AI yang sebelumnya ditulis sebagai assignment global tanpa deklarasi di dalam JavaScript ES Module. ES Module berjalan dalam strict mode, sehingga assignment tersebut melempar `ReferenceError` dan menghentikan eksekusi sisa modul, termasuk router Keuangan/AI.
- Ketiga helper kini berupa deklarasi fungsi yang aman untuk ES Module.
- Cache PWA dibump ke `cloudin-shell-v12` dan URL aset memakai `?v=1.8.3`.
- Navigasi diuji di Chromium pada viewport mobile menggunakan stub Supabase: drawer sidebar, Keuangan, dan Asisten AI berhasil berpindah panel tanpa error JavaScript.


## Upgrade to v2.0.0

1. Back up your Supabase database.
2. Run `supabase/migrations/20261205_cloudin_v20.sql` once in SQL Editor.
3. Replace the GitHub repository contents with this folder and push.
4. Redeploy Vercel. No new environment variables are required.

See `docs/CHANGELOG-v2.0.0.md` for feature limits (offline note scope and automatic backup schedule).


## Cloud-in v2.0.0

Upgrade v2.0 menambahkan Backup & Restore Center, snapshot riwayat versi catatan, Smart Global Search, antrean catatan offline dengan deteksi konflik, pusat keamanan akun (MFA TOTP, daftar browser terdaftar, aktivitas, logout global), transaksi berulang, agenda keuangan, hutang/piutang, target dana darurat, ekspor laporan PDF/Excel/CSV, widget Dashboard, dan analisis duplikasi media berbasis SHA-256 lokal.

Jalankan migrasi `supabase/migrations/20261205_cloudin_v20.sql` satu kali pada database lama setelah backup. Migrasi ini bersifat additive; tidak ada DROP TABLE/TRUNCATE. Backup otomatis harian berjalan ketika aplikasi dibuka dan koneksi tersedia, tidak berjalan saat browser sepenuhnya tertutup. Offline mode v2.0 mengantrekan perubahan teks catatan; lampiran, foto, video, dan transaksi keuangan masih memerlukan koneksi. Registrasi perangkat menyimpan riwayat browser yang pernah login, bukan daftar sesi aktif yang dapat dicabut satu per satu.
