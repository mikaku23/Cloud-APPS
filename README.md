# Cloud-in v3.0.2

Cloud-in adalah aplikasi cloud pribadi dengan Catatan, Foto/Video, Private Vault, Backup & Restore, Penyimpanan, Keuangan, dan Dashboard aktivitas.

## Upgrade v3.0.2

Gunakan ZIP lengkap, ganti seluruh isi repository dengan folder `aura-cloud`, lalu push ke GitHub agar Vercel melakukan deployment. Jangan menggabungkan sebagian file karena versi ini memperbarui alur startup, Service Worker, dan modul analitik.

Petunjuk deploy dan pemeriksaan setelah deployment ada di `docs/UPGRADE-v3.0.2.md`.

## Dashboard v3.0

Ringkasan menampilkan lima garis hitungan: Media (foto/video/enkripsi), Catatan, Backup, Arsip/Sampah, dan Transaksi. Semua garis memakai bucket kalender serta skala logaritmik bersama; angka pada kartu dan tooltip tetap angka aktual. Sisa kapasitas penyimpanan ditampilkan sebagai persentase terpisah.

## Startup v3.0.2

Halaman login dirender langsung dari HTML dan tidak ditutupi splash screen. Inisialisasi konfigurasi Supabase dan library autentikasi berjalan di latar belakang; form login menunggu inisialisasi hanya setelah pengguna menekan Masuk. Pemulihan sesi juga berjalan di latar belakang. Modul grafik tetap opsional agar kegagalan aset analitik tidak menghentikan login atau navigasi.

Tidak ada SQL migration atau environment variable baru untuk v3.0.2 apabila migrasi dasar Cloud-in v2.0 dan v2.2 sudah diterapkan.
