# Panduan setup dan deploy Cloud-in

## Jika Supabase dan Vercel sudah pernah disiapkan

Tidak perlu membuat project Supabase atau project Vercel baru. Untuk memperbarui deployment Cloud-in yang sudah ada, **jangan mengulang setup awal dari nol**. Backup database terlebih dahulu. Untuk penambahan Hybrid Storage saja, jalankan hanya `supabase/hybrid-storage.sql` seperti panduan [`HYBRID-STORAGE.md`](HYBRID-STORAGE.md); jangan menjalankan ulang `schema.sql` kecuali memang sedang menyiapkan instalasi dasar atau mengikuti migrasi versi dasar secara sengaja.

Untuk pembaruan aplikasi yang sudah ada:

1. **Backup dulu:** di Supabase, buat backup database jika project berisi data penting. Jangan hapus tabel atau bucket lama.
2. **Migrasikan bila diperlukan:** untuk memasang hanya fitur Hybrid Storage, ikuti [`HYBRID-STORAGE.md`](HYBRID-STORAGE.md) dan jalankan `supabase/hybrid-storage.sql`. `schema.sql` adalah skema dasar proyek; jangan jalankan ulang tanpa alasan pada project produksi yang sudah memiliki data.
3. **Perbarui source:** ekstrak ZIP, salin seluruh isi folder `cloud-in` ke folder repository yang terhubung ke Vercel, timpa file versi lama, lalu commit dan push ke branch repository. Jangan commit `.env` atau `assets/js/config.local.js`.
4. **Periksa Environment Variables di Vercel:** pastikan `SUPABASE_URL` dan `SUPABASE_PUBLISHABLE_KEY` sudah benar. Tambahkan `SUPABASE_SERVICE_ROLE_KEY` dan `CRON_SECRET` bila belum ada.
5. **Redeploy:** setelah push, tunggu deployment otomatis Vercel selesai atau pilih Redeploy dari dashboard.
6. **Perbarui Auth URL:** pastikan domain Vercel yang sama masih tercantum pada Supabase Authentication → URL Configuration (Site URL dan Redirect URLs).
7. **Uji login dan data lama:** login dengan akun Admin yang sudah ada, pastikan catatan lama masih terlihat, lalu coba buat album dan unggah satu foto serta satu video uji.

`SUPABASE_SERVICE_ROLE_KEY` diisi dengan Supabase Secret key (`sb_secret_...`) atau legacy `service_role` key dan hanya boleh disimpan di Vercel server Environment Variables. `CRON_SECRET` adalah token acak panjang yang kamu buat sendiri; jangan masukkan keduanya ke GitHub atau browser. Setelah mengubah Environment Variables, lakukan redeploy agar function Vercel membaca nilainya.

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
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase Secret key (`sb_secret_...`, disarankan) atau legacy `service_role`; server-only |
   | `CRON_SECRET` | String acak panjang yang kamu buat sendiri; server-only |

5. Tandai Production, Preview, dan Development sesuai kebutuhan. Dua variable terakhir hanya digunakan oleh API Cron dan jangan diekspos ke browser.
6. Klik **Deploy**.
7. Setelah berhasil, buka domain Vercel dan uji login, catatan, unggah foto, unggah video, album, dan unduh ZIP.

## 6. Aktifkan penghapusan otomatis 30 hari

`vercel.json` sudah mendaftarkan `/api/purge-trash` sekali sehari pada 03:17 UTC. Endpoint memeriksa `Authorization: Bearer <CRON_SECRET>` sebelum menggunakan `SUPABASE_SERVICE_ROLE_KEY` untuk membersihkan objek Storage dan baris database yang sudah berada di sampah selama 30 hari.

- Pastikan `SUPABASE_SERVICE_ROLE_KEY` dan `CRON_SECRET` telah diisi di Vercel sebelum deployment.
- Jangan menambahkan kedua nilai ini ke file frontend.
- Kamu dapat memeriksa hasil Cron dari **Vercel → Project → Logs / Cron Jobs**.
- Jika variabel server belum diisi, website tetap dapat dipakai, tetapi endpoint pembersihan akan merespons 503 dan pembersihan otomatis tidak aktif.


## Hybrid Storage (Tigris + Google Drive + Google Photos)

Untuk menambahkan integrasi penyimpanan hybrid pada project yang sudah berjalan, gunakan panduan terpisah [`HYBRID-STORAGE.md`](HYBRID-STORAGE.md). Panduan tersebut menjelaskan migrasi SQL tambahan, environment variables Google/Tigris, CORS bucket, dan uji penerimaan. Jangan mengaktifkan `TIGRIS_ENABLED=true` sebelum CORS dan ketentuan layanan provider dipastikan.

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


### Vercel Hobby: API function consolidation

This project uses a single deployable function at `api/router.js`. `vercel.json` rewrites all `/api/:path*` requests to that function and passes the original route in `__route`. Individual handlers and shared server-only helpers live in `api/_routes/` and `api/_lib/`. Every support JavaScript filename starts with `_`, which Vercel ignores as a Function entrypoint; only `api/router.js` is deployed as a Function. Do not move handler `.js` files back into the root `api/` directory: standalone Vercel projects detect each such file as a separate Function, and Hobby has a 12-Function deployment limit. Existing public endpoints and the `/api/purge-trash` Cron URL are preserved.
