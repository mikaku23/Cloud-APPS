# Cloud-in v3.0.1 — Test Report

## Automated checks

- `npm run check:syntax` — passed untuk aplikasi utama, modul analitik, konfigurasi, dan fungsi API.
- `npm run check` — passed **373 pemeriksaan fitur/source**, **57 assertion analitik**, dan **29 assertion startup** (total 459 pemeriksaan/assertion).
- Analytics suite menjalankan `v300RenderSvgPlot()` terhadap data sintetis dan memverifikasi lima grup SVG serta identitas drill-down.
- Startup suite memverifikasi tidak ada static import modul grafik, dynamic import mempunyai fallback, pemanggilan boot berada di akhir modul, batas waktu konfigurasi/library/session, first paint tidak menunggu hidrasi cloud, watchdog placeholder, dan pemulihan renderer.
- Helper batas waktu diuji dengan promise yang sukses dan promise yang sengaja tidak pernah selesai.
- Empat paket yang diberikan pengguna (v2.2.7, v2.2.8, v2.2.10, v3.0.0) telah dibandingkan pada startup, auth, workspace hydration, dashboard renderer, dan cache aset.
- ZIP final harus lulus pemeriksaan integritas dan pengujian ulang setelah diekstrak.

## Findings dari perbandingan versi

- v2.2.7 masih menggunakan startup serial: halaman baru diganti setelah pembacaan awal selesai. Ini dapat bekerja pada koneksi yang lancar, tetapi rentan terhadap query yang tidak selesai.
- v2.2.8 menambah beberapa pekerjaan workspace ke rangkaian `await`/`Promise.all` sebelum pergantian halaman. Satu request lambat dapat menahan tampilan.
- v2.2.10 memindahkan banyak pekerjaan ke hidrasi latar, tetapi proses first paint masih berada di dalam rantai wrapper `enterWorkspace` lama dan `switchView(rootView, true)` masih dapat memicu loader modul. Tidak ada fallback final yang menjamin placeholder diganti jika proses render melempar exception.
- v3.0.0 menambahkan static ES-module import ke modul chart di baris pertama `app.js`. Jika file chart gagal diambil (404, stale deployment/cache, atau koneksi), browser membatalkan evaluasi seluruh `app.js`, sehingga boot/auth/navigasi tidak berjalan sama sekali.

## Perubahan v3.0.1

- Hapus ketergantungan static import grafik; chart dimuat memakai dynamic import dengan `.catch` yang mengubah kegagalan menjadi status panel analitik saja.
- Pindahkan pemanggilan `boot()` ke akhir file setelah semua fungsi dan wrapper terdaftar.
- Satukan pemilik `enterWorkspace`: route 10 menit diputuskan sekali, shell dan halaman dirender sinkron dari state lokal, lalu semua query cloud dimulai terpisah.
- Render route dengan `switchView(rootView, false)` agar first paint tidak menunggu load per-modul.
- Tambahkan watchdog untuk placeholder spesifik `Menyiapkan dashboard...`, fallback Dashboard ketika renderer gagal, batas waktu konfigurasi/Supabase client/getSession, dan `finally` untuk menutup splash.
- Hidrasi background yang gagal dicatat ke diagnostics/console tanpa menyembunyikan Dashboard.

## Analytics metric rules

Ringkasan mempunyai lima event-count lines: Media, Catatan, Backup, Arsip/Sampah, dan Transaksi. Kelimanya berbagi rentang kalender dan satu pemetaan skala logaritmik; nilai kartu/tooltip tetap angka sebenarnya. Persentase sisa penyimpanan tidak dicampurkan dengan hitungan item.

## Test boundary

Pemeriksaan ini berupa syntax, static/source assertions, fungsi analitik yang dijalankan pada data sintetis, dan simulasi helper timeout. Pengujian browser interaktif pada lingkungan ini dibatasi karena browser tidak diizinkan mengakses local web server. Pengujian langsung pada Supabase produksi, RLS, Storage, deployment Vercel, dan perangkat fisik tetap harus dilakukan setelah deploy. Jangan menganggap pemeriksaan lokal ini sebagai verifikasi akun cloud live.
