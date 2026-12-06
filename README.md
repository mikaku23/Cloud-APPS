# Cloud-in v3.0.1

Cloud-in adalah aplikasi cloud pribadi dengan Catatan, Foto/Video, Private Vault, Backup & Restore, Penyimpanan, Keuangan, dan Dashboard aktivitas.

## Upgrade v3.0.1

Gunakan ZIP lengkap, ganti seluruh isi repository dengan folder `aura-cloud`, lalu push ke GitHub agar Vercel melakukan deployment. Jangan menggabungkan sebagian file karena versi ini memperbarui alur startup, Service Worker, dan modul analitik.

Petunjuk deploy dan pemeriksaan setelah deployment ada di `docs/UPGRADE-v3.0.1.md`.

## Dashboard v3.0

Ringkasan menampilkan lima garis hitungan: Media (foto/video/enkripsi), Catatan, Backup, Arsip/Sampah, dan Transaksi. Semua garis memakai bucket kalender serta skala logaritmik bersama; angka pada kartu dan tooltip tetap angka aktual. Sisa kapasitas penyimpanan ditampilkan sebagai persentase terpisah.

## Startup v3.0.1

Dashboard dirender dari state lokal terlebih dahulu setelah sesi akun terverifikasi. Hidrasi Supabase, sinkronisasi, dan pembacaan analitik berjalan di latar belakang. Modul grafik dimuat secara opsional agar kegagalan aset grafik tidak menghentikan login dan navigasi. Pemuatan konfigurasi, library autentikasi, dan pemeriksaan sesi dibatasi waktunya; bila renderer gagal, aplikasi menampilkan Dashboard pemulihan, bukan placeholder tanpa akhir.

Tidak ada SQL migration atau environment variable baru untuk v3.0.1 apabila migrasi dasar Cloud-in v2.0 dan v2.2 sudah diterapkan.
