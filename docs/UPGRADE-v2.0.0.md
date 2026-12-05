# Upgrade Aura Cloud v1.11.0 → v2.0.0

Dokumen ini untuk project Supabase/Vercel yang sudah menjalankan Aura Cloud v1.11.0. **Jangan buat project Supabase baru dan jangan jalankan ulang `supabase/schema.sql`.** Migrasi v2.0 bersifat additive; tabel lama tidak dihapus atau di-truncate.

## Sebelum mulai

1. Buat backup database Supabase dan pastikan file penting masih dapat dibuka dari Storage.
2. Pastikan migrasi yang menjadi fondasi v1.11 sudah diterapkan pada database: `20261204_cloudin_v16_private_bulk.sql`, `20261204_cloudin_finance.sql`, dan `20261204_cloudin_finance_v2.sql`. Project v1.11 yang berjalan normal semestinya sudah memilikinya. Jika salah satunya belum diterapkan, jalankan yang belum ada secara berurutan sebelum v2.0.
3. Jangan mengirimkan `SUPABASE_SECRET_KEY`, `CRON_SECRET`, atau `OPENROUTER_API_KEY` ke GitHub/chat.

## 1. Jalankan migrasi v2.0

1. Buka `supabase/migrations/20261205_cloudin_v20.sql`.
2. Salin seluruh isi file ke Supabase → SQL Editor → New query.
3. Jalankan sebagai project owner.
4. Pilih **Run and enable RLS** jika Supabase menampilkan pemeriksaan keamanan.
5. Pastikan tabel `note_versions`, `cloudin_activity_logs`, `cloudin_devices`, `cloudin_backups`, `finance_recurring_rules`, `finance_liabilities`, dan `finance_recurring_runs` sudah dibuat serta RLS aktif.

Migrasi dapat dijalankan ulang: tabel menggunakan `IF NOT EXISTS`, policy dibuat ulang secara eksplisit, dan fungsi memakai `CREATE OR REPLACE`. Tetap simpan backup sebelum mengubah database produksi.

## 2. Environment Variables

Tidak ada nama Environment Variable baru pada v2.0. Pastikan Vercel Production tetap memiliki:

| Variable | Kegunaan |
|---|---|
| `SUPABASE_URL` | URL project Supabase |
| `SUPABASE_PUBLISHABLE_KEY` | Akses browser yang dibatasi RLS |
| `SUPABASE_SECRET_KEY` | Server/Cron saja; jangan pernah ke browser |
| `CRON_SECRET` | Proteksi endpoint Cron |
| `OPENROUTER_API_KEY` | DeepSeek melalui OpenRouter; server saja |

Setelah mengganti source, lakukan Redeploy agar runtime functions membaca konfigurasi dan file baru.

## 3. Ganti source dan deploy

1. Ekstrak ZIP v2.0.0.
2. Ganti isi repository GitHub dengan isi folder `aura-cloud` dari ZIP.
3. Pastikan `.env`, `assets/js/config.local.js`, dan key rahasia tidak ikut di-commit.
4. Commit dan push ke branch yang terhubung ke Vercel.
5. Redeploy dan tunggu status **Ready**.
6. Tutup lalu buka kembali PWA/Chrome agar Service Worker v2 mengambil aset terbaru.

## 4. Fitur dan batas operasional v2.0

- **Backup & Restore:** backup lokal ZIP dan backup cloud private. Backup cloud otomatis harian hanya berjalan saat aplikasi dibuka, pengguna sudah login, dan koneksi tersedia; browser yang tertutup sepenuhnya tidak dapat menjalankan jadwal. Restore menggunakan mode merge, dibatasi ke akun yang membuat backup, dan tidak menghapus record lain yang tidak terdapat di ZIP. File yang gagal diunduh saat backup dicatat di `objects-manifest.json` dan metadata file itu dilewati ketika restore.
- **Private Vault:** objek tetap disalin sebagai ciphertext; backup tidak membuka atau men-dekripsi isi Vault. Simpan PIN/recovery material dengan aman.
- **Version History:** snapshot otomatis untuk perubahan isi/judul/status draf/tag Catatan setelah migrasi dipasang. Ini bukan version history untuk foto/video.
- **Smart Global Search:** mencari Catatan, media, album, dan transaksi milik akun. Pinned dan Arsip ikut dicari; Private Vault dikecualikan. UI menampilkan hasil terbatas per jenis agar pencarian cepat.
- **Offline & Smart Sync:** antrean offline saat ini untuk teks Catatan. Lampiran, upload media, Private Vault, dan transaksi Keuangan tetap memerlukan koneksi. Jika versi lokal dan cloud berubah bersamaan, aplikasi meminta pengguna memilih versi.
- **Finance Intelligence:** transaksi berulang tidak otomatis mendebit dompet di latar belakang. Pengguna menekan **Catat sekarang** saat jadwal jatuh tempo; RPC menggunakan constraint occurrence agar satu jadwal tidak tercatat dua kali. Hutang/piutang yang dibayar dicatat sebagai transaksi dan perubahan saldo dalam satu RPC atomik.
- **AI Storage Intelligence:** deteksi duplikat memakai SHA-256 di browser, bukan mengirim isi foto/video ke OpenRouter. Pemindaian duplikat hanya mengunduh kandidat file berukuran maksimal 30 MB; Vault dikecualikan. Pengguna harus memilih dan mengonfirmasi tindakan penghapusan.
- **Security Center:** MFA TOTP dan riwayat browser/perangkat terdaftar tersedia. Daftar perangkat adalah riwayat browser yang pernah login, bukan kontrol untuk mencabut satu sesi perangkat tertentu; logout global mengakhiri seluruh sesi. Passkey dan pencabutan sesi satu perangkat belum termasuk v2.0.
- **Ekspor:** CSV langsung; XLSX menggunakan pustaka yang dimuat saat diminta; PDF membuka dialog cetak browser sehingga pengguna dapat memilih Save as PDF.

## 5. Pemeriksaan setelah deployment

1. Login dengan akun lama; pastikan Catatan, foto/video, album, Vault, dan transaksi lama tetap ada.
2. Ubah satu Catatan, buka Riwayat, lalu pulihkan versi sebelumnya.
3. Jalankan backup lokal ZIP; buka ZIP dan cek `backup.json`, `objects-manifest.json`, serta folder `objects/`.
4. Uji restore ke akun asal menggunakan salinan backup kecil/lingkungan uji terlebih dahulu.
5. Matikan internet, edit Catatan teks, hidupkan internet, lalu uji antrean dan konflik.
6. Buat jadwal transaksi berulang bertanggal 31, uji jatuh tempo Februari, lalu pastikan jadwal berikutnya kembali ke tanggal jangkar bulan berikutnya.
7. Uji hutang/piutang dengan transaksi bernominal kecil dan cek histori serta saldo dompet.
8. Aktifkan MFA TOTP hanya setelah menyiapkan aplikasi authenticator dan kode pemulihan.
9. Tanyakan AI tentang satu kategori keuangan/penyimpanan dan pastikan angka yang disebut cocok dengan halaman sumber.

Pemeriksaan lokal tidak dapat menggantikan tes pada database, Storage, akun OpenRouter, Cron Vercel, dan perangkat fisik milik pengguna.
