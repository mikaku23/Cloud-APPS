# Panduan setup dan deploy Cloud-in

## Jika Supabase dan Vercel sudah pernah disiapkan

Tidak perlu membuat project Supabase atau project Vercel baru. Untuk memperbarui deployment AURA Cloud/Cloud-in yang sudah ada:

1. **Backup dulu:** di Supabase, buat backup database jika project berisi data penting. Jangan hapus tabel atau bucket lama.
2. **Migrasikan database:** untuk upgrade dari Cloud-in v1.5.x, jalankan hanya `supabase/migrations/20261204_cloudin_v16_private_bulk.sql` melalui Supabase SQL Editor. Jangan jalankan ulang `supabase/schema.sql` pada database produksi yang sudah berisi data; file `schema.sql` ditujukan untuk instalasi baru. Migrasi v1.6 menambahkan metadata privat dan memperbarui fungsi pengelompokan galeri tanpa menghapus tabel atau baris yang sudah ada. Tetap lakukan backup terlebih dahulu.
3. **Perbarui source:** ekstrak ZIP, salin seluruh isi folder `cloud-in` ke folder repository yang terhubung ke Vercel, timpa file versi lama, lalu commit dan push ke branch repository. Jangan commit `.env` atau `assets/js/config.local.js`.
4. **Periksa Environment Variables di Vercel:** pastikan `SUPABASE_URL` dan `SUPABASE_PUBLISHABLE_KEY` sudah benar. Tambahkan `SUPABASE_SECRET_KEY` dan `CRON_SECRET` bila belum ada.
5. **Redeploy:** setelah push, tunggu deployment otomatis Vercel selesai atau pilih Redeploy dari dashboard.
6. **Perbarui Auth URL:** pastikan domain Vercel yang sama masih tercantum pada Supabase Authentication → URL Configuration (Site URL dan Redirect URLs).
7. **Uji login dan data lama:** login dengan akun Admin yang sudah ada, pastikan catatan lama masih terlihat, lalu coba buat album dan unggah satu foto serta satu video uji.

`SUPABASE_SECRET_KEY` diisi dengan Supabase Secret key (`sb_secret_...`) dan hanya boleh disimpan di Vercel server Environment Variables. 
> Kompatibilitas: kode juga masih menerima nama variabel lama `SUPABASE_SERVICE_ROLE_KEY`. Jika memakai API key Supabase baru, utamakan `SUPABASE_SECRET_KEY` dengan nilai `sb_secret_...`.

`CRON_SECRET` adalah token acak panjang yang kamu buat sendiri; jangan masukkan keduanya ke GitHub atau browser. Setelah mengubah Environment Variables, lakukan redeploy agar function Vercel membaca nilainya.

Jika URL deployment sebelumnya masih `https://cloud-apps.vercel.app`, kamu dapat mempertahankan URL itu; tidak perlu membuat domain baru selama project Vercel yang sama masih terhubung ke repository.

---

## 1. Buat project Supabase

1. Buka Supabase dan buat project baru.
2. Simpan database password di password manager. Password ini tidak diperlukan di frontend.
3. Buka **Project Settings → API** dan salin `Project URL` serta `Publishable key` (atau legacy anon key bila project masih menggunakannya).

## 2. Import database dan Storage policy

1. Buka project → **SQL Editor → New query**.
2. Buka file `supabase/schema.sql` dari ZIP Cloud-in.
3. Salin seluruh isinya ke SQL Editor lalu klik **Run**.
4. Pastikan hasil pemeriksaan terakhir menunjukkan RLS aktif untuk tabel `notes`, `note_attachments`, `albums`, `photos`, dan `private_vault_settings`.
5. Buka **Storage**. Bucket `cloud-media`, `cloud-photos`, dan `note-attachments` harus berstatus **Private**. Skema membuat bucket dan policy tersebut.

`schema.sql` mempertahankan tabel catatan/foto dari versi sebelumnya, menambahkan tabel album dan pengaturan vault, dan mengaitkan foto lama yang belum memiliki album ke album default Foto.

## 3. Buat akun Admin

1. Buka **Authentication → Users → Add user**.
2. Masukkan email dan password Admin.
3. Pastikan akun dibuat dan dapat login.
4. Buka **Authentication → URL Configuration**. Tambahkan domain Vercel ke Site URL dan Redirect URLs, misalnya `https://cloud-in.vercel.app/**` serta domain custom jika ada.
5. Matikan **Allow new users to sign up / Enable sign ups** pada Authentication settings. Buat akun berikutnya hanya melalui dashboard Supabase.

## 4. Upload ke GitHub

1. Ekstrak ZIP.
2. Buat repository GitHub baru, misalnya `cloud-in`.
3. Upload semua isi folder proyek ke root repository.
4. Jangan upload `.env`, `assets/js/config.local.js`, service-role key, database password, ataupun `CRON_SECRET`.
5. `.gitignore` sudah mengecualikan file konfigurasi lokal dan environment file.

## 5. Deploy ke Vercel

1. Login ke Vercel dan pilih **Add New → Project**.
2. Import repository GitHub `cloud-in`.
3. Framework preset: **Other**. Build command dan output directory tidak diperlukan untuk frontend statis; `vercel.json` menangani routing dan fungsi API.
4. Pada **Environment Variables**, masukkan:

   | Variable | Value |
   |---|---|
   | `SUPABASE_URL` | Project URL Supabase |
   | `SUPABASE_PUBLISHABLE_KEY` | Publishable key Supabase |
   | `SUPABASE_SECRET_KEY` | Supabase Secret key (`sb_secret_...`); server-only |
   | `CRON_SECRET` | String acak panjang yang kamu buat sendiri; server-only |

5. Tandai Production, Preview, dan Development sesuai kebutuhan. Dua variable terakhir hanya digunakan oleh API Cron dan jangan diekspos ke browser.
6. Klik **Deploy**.
7. Setelah berhasil, buka domain Vercel dan uji login, catatan, unggah foto, unggah video, album, dan unduh ZIP.

## 6. Aktifkan penghapusan otomatis 30 hari

`vercel.json` sudah mendaftarkan `/api/purge-trash` sekali sehari pada 03:17 UTC. Endpoint memeriksa `Authorization: Bearer <CRON_SECRET>` sebelum menggunakan `SUPABASE_SECRET_KEY` untuk membersihkan objek Storage dan baris database yang sudah berada di sampah selama 30 hari.

- Pastikan `SUPABASE_SECRET_KEY` dan `CRON_SECRET` telah diisi di Vercel sebelum deployment.
- Jangan menambahkan kedua nilai ini ke file frontend.
- Kamu dapat memeriksa hasil Cron dari **Vercel → Project → Logs / Cron Jobs**.
- Jika variabel server belum diisi, website tetap dapat dipakai, tetapi endpoint pembersihan akan merespons 503 dan pembersihan otomatis tidak aktif.

## 7. Pasang sebagai aplikasi Chrome

1. Buka URL HTTPS Cloud-in melalui Chrome.
2. Buka menu ⋮.
3. Pilih **Install app** atau **Tambahkan ke layar utama**.
4. Konfirmasi pemasangan.
5. Jika perangkat masih memakai ikon aplikasi versi lama, hapus shortcut lama lalu pasang ulang setelah service worker dan manifest versi baru terunduh.

## 8. Pengaturan tampilan dan kuota

- Tema terang/gelap tersimpan secara lokal pada perangkat.
- Pratinjau Auto/Mobile/Tablet/Desktop hanya mengubah tampilan, tidak mengubah data.
- Kapasitas pada menu Penyimpanan adalah kapasitas visual yang diatur pengguna. Sesuaikan di Pengaturan berdasarkan paket Supabase yang digunakan; jangan menganggapnya sebagai pembacaan kuota server secara real time.

## 9. Pengujian setelah deploy

Gunakan akun Admin dan tes setidaknya:

1. Login, logout, dan login kembali.
2. Membuat catatan, mengubahnya, membuat draf, pinned, arsip, sampah, dan pemulihan.
3. Upload beberapa gambar ke album Foto.
4. Upload satu atau lebih video ke album Video.
5. Buka album, buka grup tanggal, tekan-tahan file dan album.
6. Pilih beberapa hari/file dan unduh ZIP.
7. Buat PIN/password/pola ruang pribadi, buat album private, unggah file, keluar dari ruang pribadi, lalu masuk ulang.
8. Tes pertanyaan pemulihan ruang pribadi.
9. Periksa status koneksi database pada Pengaturan.
10. Hapus item uji dan pastikan pemulihan/retensi sampah berjalan.

Tes cloud nyata harus dilakukan pada project Supabase dan domain Vercel milik pemilik aplikasi; pemeriksaan lokal tidak dapat menggantikan pengujian akun dan Storage produksi.

## Upgrade from Cloud-in v1.5.x to v1.6.0

1. Back up the Supabase database.
2. Run `supabase/migrations/20261204_cloudin_v16_private_bulk.sql` in Supabase SQL Editor. Do not delete or recreate existing tables.
3. Replace the GitHub repository contents with this release, keeping local secrets out of Git.
4. Confirm `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, and `CRON_SECRET` exist in Vercel Production.
5. Redeploy Vercel and test normal upload, Vault upload, conversion to private, Archive/Trash selection, and restore/permanent deletion.

Private media uploads are encrypted in the browser and their filename/MIME metadata is encrypted separately. Ordinary albums and daily stacks query only `is_encrypted = false`; the Vault queries only `is_encrypted = true`.


## Upgrade from Cloud-in v1.6.0 to v1.6.1

Version 1.6.1 changes navigation, topbar actions, gallery back-navigation, and the post-authentication continuation of Vault encryption actions. It does **not** change the database schema, Storage bucket layout, or Environment Variable names. No SQL migration is required when upgrading from v1.6.0.

1. Keep the existing Supabase project and data. A database backup is still recommended before any production update.
2. Replace the GitHub repository files with the contents of the `cloud-in` folder from the v1.6.1 ZIP. Do not upload `.env` or local configuration files.
3. Keep the existing Vercel Production variables: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, and `CRON_SECRET`.
4. Commit and push the replacement files to the connected GitHub branch.
5. In Vercel, confirm the new deployment is Ready. If automatic deployment is disabled, redeploy manually.
6. Close and reopen the installed PWA or refresh the website. The service-worker cache was bumped to `cloudin-shell-v5` so clients can fetch the new assets.
7. Verify the navbar Select/Add buttons, Archive restore-all, Trash permanent-delete, album/day/photo back navigation, and moving a normal photo, day stack, and album into the Vault after unlocking.

Do not run `supabase/schema.sql` or the v1.6.0 migration again for this UI-only update.


## Upgrade Cloud-in 1.7.0: Finance + AI

1. Run `supabase/migrations/20261204_cloudin_finance.sql` once in the existing Supabase SQL Editor. It creates owner-scoped finance tables with RLS; it does not replace existing tables.
2. In Vercel Project Settings → Environment Variables, add `OPENROUTER_API_KEY` with the OpenRouter key. Keep it in **Production** (and Preview if you test previews). Never add it to `assets/js/config.js`, `config.local.js`, or GitHub.
3. Keep `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` configured as before. The AI endpoint verifies the logged-in Supabase user before calling OpenRouter.
4. Deploy the updated repository. The sidebar gains Keuangan and Asisten AI; the mobile dock remains unchanged.

The assistant sends only context selected by the user query. It never receives Private Vault files, Vault keys, or raw credentials. Note searches are handled locally; requests matching password/PIN/token/API-key terms are not sent as note contents.


## Upgrade Aura Cloud / Cloud-in 1.8.0

Versi 1.8.0 merapikan dashboard Keuangan, menambahkan laporan multi-periode dan pengaturan kategori berikon, memperluas konteks AI, membuat inventaris Penyimpanan dibaca secara paginasi, dan memperbaiki panel chat. Topbar dan dock tetap mengikuti struktur yang sudah ada.

1. Backup database sebelum mengubah schema. Jangan hapus project, tabel, bucket, atau akun Admin lama.
2. Jika tabel `finance_categories` belum ada, atau aplikasi menampilkan pesan bahwa migrasi kategori belum tersedia, jalankan `supabase/migrations/20261204_cloudin_finance_v2.sql` satu kali melalui Supabase SQL Editor. Migrasi v2 memakai `IF NOT EXISTS`, mengganti policy dengan aman, dan tidak menghapus transaksi atau dompet. Jika migrasi v2 sebelumnya sudah berhasil dijalankan, tidak perlu menjalankannya lagi.
3. Pastikan Environment Variables Vercel berisi `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `CRON_SECRET`, serta `OPENROUTER_API_KEY`. Nilai `OPENROUTER_API_KEY` adalah key OpenRouter dan hanya boleh disimpan sebagai Secret pada Vercel. Jangan memasukkan token ke source code, ZIP, GitHub, atau chat.
4. Ganti isi repository GitHub dengan seluruh isi folder `aura-cloud` dari paket v1.8.0. Jangan commit `.env`, `assets/js/config.local.js`, atau secret apa pun.
5. Push perubahan dan tunggu Vercel menampilkan deployment **Ready**. Lakukan redeploy setelah mengubah Environment Variables.
6. Muat ulang aplikasi atau tutup/buka kembali PWA.
7. Uji login, pencatatan transaksi uji, transfer antar-dompet, kategori ikon, laporan periode, Asisten AI, analisis Penyimpanan, serta pemilihan file hasil rekomendasi.

### Konfigurasi AI dan durasi API

- Tambahkan `OPENROUTER_API_KEY` pada Vercel Production (dan Preview bila diperlukan). Backend memanggil model `deepseek/deepseek-chat` melalui `api/assistant.js`.
- Endpoint memverifikasi access token Supabase terlebih dahulu. API key OpenRouter tidak pernah dikirim ke browser.
- `api/assistant.js` dikonfigurasi dengan `maxDuration: 60` detik agar permintaan model memiliki ruang waktu yang cukup; batas aktual tetap mengikuti fitur komputasi dan paket Vercel yang aktif.
- AI hanya menerima ringkasan data yang relevan dengan pertanyaan. Private Vault, kunci enkripsi, password, PIN, dan token tidak dikirim.
- Analisis Smart Cleanup mengirim metadata file (nama, tipe, ukuran, tanggal, status) dan tidak membaca isi foto/video. File hanya dipindahkan ke Sampah setelah pengguna memilih dan mengonfirmasi.

Tidak ada migrasi SQL baru untuk perubahan UI/AI v1.8.0. Migrasi `finance_v2` hanya diperlukan bila belum pernah diterapkan pada database yang digunakan.


## Upgrade Aura Cloud / Cloud-in 1.8.1

Versi 1.8.1 memperbaiki navigasi halaman Keuangan dan Asisten AI pada mobile. Router kini menampilkan panel Finance/Assistant secara eksplisit; pratinjau perangkat Mobile mempertahankan sidebar sebagai drawer yang dapat dibuka dari tombol hamburger. Tidak ada perubahan skema database atau Environment Variables untuk perbaikan ini.

1. Ganti source repository dengan seluruh isi folder `aura-cloud` dari paket v1.8.1.
2. Commit dan push ke GitHub.
3. Redeploy project Vercel.
4. Tutup lalu buka ulang aplikasi. Service Worker cache diperbarui menjadi `cloudin-shell-v10`; bila perangkat masih menampilkan versi lama, tutup PWA/browser tab sepenuhnya lalu buka kembali.
