# Cloud-in v3.0.1 — Startup Reliability Fix

## Perbaikan utama

- Modul analitik Dashboard tidak lagi menjadi static ES-module dependency. Modul grafik dimuat secara dinamis dan kegagalan file/chart hanya menonaktifkan panel grafik, bukan seluruh aplikasi.
- Pemulihan konfigurasi, library Supabase, dan pemeriksaan sesi memiliki batas waktu.
- Pemanggilan `boot()` dipindahkan ke akhir modul, setelah seluruh fungsi, listener, dan wrapper aplikasi selesai terdaftar.
- Alur `enterWorkspace` disederhanakan menjadi satu pemilik: validasi user, putuskan halaman berdasarkan kebijakan idle 10 menit, tampilkan halaman dari state lokal, lalu jalankan hidrasi cloud secara terpisah.
- Pemuatan data cloud tidak lagi ditunggu sebelum first paint. Catatan, media, album, Vault, kalender, penyimpanan, sampah, sinkronisasi offline, dan antrean media tetap diproses di latar belakang melalui tugas yang memiliki batas waktu.
- Tambah fallback Dashboard jika renderer gagal dan watchdog yang hanya mengganti placeholder awal `Menyiapkan dashboard...` apabila masih tersisa setelah waktu tunggu.
- Penutupan splash dijamin melalui `finally`, termasuk ketika boot extension atau pemasangan auth listener gagal.

## Dipertahankan

- Model grafik v3.0.0: lima garis hitungan kejadian dengan kalender dan skala bersama; persentase sisa penyimpanan tetap dipisah.
- Backup/restore, Vault, sinkronisasi offline, history navigation, dan kebijakan pemulihan halaman 10 menit.
- Tidak ada perubahan skema database atau environment variables.


### Startup hardening follow-up

- The Service Worker now precaches `app.js` and the rest of the core shell as required assets, but caches `dashboard-chart-v300.js` as optional. A missing chart asset no longer prevents the new worker from activating and leaving an older worker in control.
- A synthetic Service Worker install test deliberately returns a 404 for the optional chart file and verifies that core caching completes and `skipWaiting()` is still called.

- Startup now requests the Service Worker script with `updateViaCache: "none"` and explicitly asks the registration to update, reducing the chance that a stale worker continues to serve the v3.0.0 startup module.
