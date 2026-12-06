# Cloud-in v3.0.0

Cloud-in adalah aplikasi cloud pribadi dengan Catatan, Foto/Video, Private Vault, Backup & Restore, Penyimpanan, Keuangan, dan Dashboard aktivitas.

## Upgrade v3.0.0

Gunakan paket ZIP lengkap, ganti seluruh isi repository dengan folder `aura-cloud`, lalu push ke GitHub agar Vercel melakukan deployment. Jangan hanya mengganti `app.js`: v3.0 menambahkan `assets/js/dashboard-chart-v300.js`.

Lihat `docs/UPGRADE-v3.0.0.md` untuk langkah deploy dan pemeriksaan pascadeploy.

## Dashboard v3.0

Ringkasan menampilkan lima garis hitungan: Media (foto/video/enkripsi), Catatan, Backup, Arsip/Sampah, dan Transaksi. Semua garis menggunakan bucket kalender yang sama dan skala visual logaritmik bersama; angka pada kartu dan tooltip adalah jumlah sebenarnya. Sisa penyimpanan tampil sebagai persen terpisah agar tidak tercampur dengan jumlah data.

Tidak ada SQL migration atau environment variable baru untuk v3.0.0 jika migrasi dasar Cloud-in v2.0 sudah diterapkan.
