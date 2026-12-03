# Panduan Hybrid Storage Cloud-in

Dokumen ini menjelaskan integrasi tambahan Tigris, Google Drive, dan Google Photos tanpa mengganti autentikasi Supabase atau memindahkan file lama.

## Prinsip kompatibilitas

- Supabase Auth tetap menjadi satu-satunya login Cloud-in.
- Supabase Postgres tetap menyimpan metadata, catatan, album, dan status file.
- File lama di bucket Supabase tidak dipindahkan dan tetap dibaca melalui `bucket_id` yang sudah tersimpan.
- Private Vault tetap memakai bucket Supabase `cloud-media`; file dienkripsi di browser sebelum diunggah. Jangan arahkan file terenkripsi ke Tigris.
- Google Drive menyimpan file di akun Google milik pengguna. Cloud-in hanya menyimpan metadata file yang dipilih/diunggah melalui aplikasi.
- Google Photos Picker hanya mengimpor foto/video yang dipilih sendiri oleh pengguna. File asli di Google Photos tidak dihapus.
- Tigris bersifat opt-in. Jika `TIGRIS_ENABLED` tidak bernilai `true`, upload media baru tetap menggunakan alur Supabase Storage lama.

## Sebelum memulai

1. Buat backup database Supabase.
2. Jangan hapus bucket Supabase `cloud-media`, `cloud-photos`, atau `note-attachments`.
3. Jangan menghapus atau mengganti OAuth Client yang sudah dibuat.
4. Pastikan domain produksi benar-benar `https://cloud-apps.vercel.app`. Jika domain berubah, perbarui Vercel environment, Google OAuth redirect/origins, dan Tigris CORS.

## 1. Jalankan migrasi Supabase tambahan

Migrasi ini terpisah dari `schema.sql` dan hanya dijalankan setelah backup:

1. Buka Supabase → SQL Editor → New query.
2. Buka file `supabase/hybrid-storage.sql`.
3. Salin seluruh SQL ke editor dan jalankan satu kali.
4. Pastikan tabel berikut berhasil dibuat: `google_connections`, `cloud_files`, dan `google_photos_sessions`.
5. Pastikan kolom `photos.source_provider` tersedia.

Migrasi ini bersifat additive. Ia tidak menghapus baris `photos`, tabel lama, bucket, maupun objek Storage. Tabel token Google tidak dapat dibaca oleh role `anon` atau `authenticated`; API Vercel mengaksesnya menggunakan service role.

Jangan menjalankan `DROP`, menghapus tabel lama, atau mengimpor ulang database dari awal untuk memasang integrasi ini.

## 2. Environment Variables Vercel

Buka Vercel → Project `cloud-apps` → Settings → Environment Variables. Tambahkan/pertahankan variabel berikut pada Production.

### Supabase yang sudah ada

| Variable | Keterangan |
|---|---|
| `SUPABASE_URL` | URL project Supabase |
| `SUPABASE_PUBLISHABLE_KEY` | Publishable key yang boleh digunakan browser |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret/service-role key; hanya server |
| `CRON_SECRET` | Secret untuk cron dan penandatanganan state OAuth |

### Google yang sudah disiapkan

| Variable | Keterangan |
|---|---|
| `GOOGLE_DRIVE_CLIENT_ID` | OAuth Client ID Web |
| `GOOGLE_DRIVE_CLIENT_SECRET` | OAuth Client Secret; server-only |
| `GOOGLE_PICKER_API_KEY` | API key terbatas untuk Google Picker; nilainya dikirim oleh `/api/config` ke browser |
| `GOOGLE_CLOUD_PROJECT_NUMBER` | Project Number numerik Google Cloud, bukan Project ID |

### Tambahan wajib untuk koneksi Google

Buat kunci enkripsi secara lokal dengan Node.js:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Tambahkan hasilnya sebagai:

| Variable | Value |
|---|---|
| `GOOGLE_TOKEN_ENCRYPTION_KEY` | String acak 64 karakter hex hasil perintah di atas |

PENTING:
- Jangan kirim nilai ini melalui chat, jangan commit ke GitHub, dan jangan menaruhnya pada file frontend.
- Simpan salinan aman di password manager.
- Jangan mengubah nilainya setelah koneksi Google disimpan. Mengubahnya membuat refresh token yang sudah terenkripsi tidak dapat dibaca; pengguna harus menghubungkan ulang Google.

### Tigris

Kode memakai default berikut jika variabel opsional belum ditambahkan. Untuk konfigurasi eksplisit, tambahkan:

| Variable | Value |
|---|---|
| `AWS_ACCESS_KEY_ID` | Access Key ID Tigris |
| `AWS_SECRET_ACCESS_KEY` | Secret Access Key Tigris; server-only |
| `AWS_ENDPOINT_URL_S3` | `https://t3.storage.dev` |
| `AWS_REGION` | `auto` |
| `TIGRIS_BUCKET` | `aura-cloud-files` |
| `TIGRIS_ENABLED` | `false` dahulu; lihat catatan penggunaan di bawah |

`AWS_ACCESS_KEY_ID` dan `AWS_SECRET_ACCESS_KEY` harus memakai key yang hanya diberi role Read-write pada bucket `aura-cloud-files`. Jangan gunakan Admin access atau All buckets access.

### URL OAuth

Default project ini sudah mengarah ke domain produksi. Jika ingin mengatur eksplisit:

| Variable | Value |
|---|---|
| `APP_BASE_URL` | `https://cloud-apps.vercel.app` |
| `GOOGLE_DRIVE_REDIRECT_URI` | `https://cloud-apps.vercel.app/api/google/drive/callback` |

Redirect URI harus sama persis dengan URI yang tercantum pada OAuth Client Web di Google Cloud Console.

### Catatan penting tentang Tigris

Tigris dinonaktifkan secara default (`TIGRIS_ENABLED=false` atau tidak diisi) supaya source yang baru dipasang tidak tiba-tiba mengubah lokasi upload. Dalam kondisi ini, upload tetap memakai Supabase Storage yang sudah berjalan.

Aktifkan `TIGRIS_ENABLED=true` hanya setelah:
1. CORS bucket telah diatur;
2. tes upload/read/delete berhasil;
3. kamu memastikan penggunaan Tigris sesuai ketentuan layanan yang berlaku.

Ketentuan layanan resmi Tigris ([Service Terms](https://site.tigrisdata.com/service-terms)) membatasi penggunaan layanan untuk penggunaan internal dan memuat pembatasan penyediaan layanan kepada pihak ketiga. Karena itu, sebelum membuka Cloud-in sebagai layanan multi-pengguna publik atau menawarkan ruang simpan kepada pengguna lain, minta persetujuan tertulis Tigris atau gunakan provider yang mengizinkan skenario SaaS tersebut. Jangan menganggap Free tier otomatis memberi hak untuk menjual/menyediakan storage kepada pihak lain.

## 3. Atur CORS bucket Tigris

Bucket tetap Private. CORS tidak membuat bucket menjadi publik; CORS hanya mengizinkan browser pada origin tertentu melakukan permintaan lintas domain.

Pada Tigris Console, buka bucket `aura-cloud-files` → Settings → CORS Configuration. Tambahkan rule:

- Allowed Origins: `https://cloud-apps.vercel.app`
- Allowed Methods: `GET`, `PUT`, `HEAD`
- Allowed Headers: `Content-Type`, `Range`
- Expose Headers: `ETag`
- Max Age: `3600`

Jangan gunakan origin `*` untuk aplikasi ini. Jika domain Vercel berubah atau menggunakan domain custom, tambahkan origin yang tepat.

Jika console tidak menyediakan pengaturan CORS, gunakan Tigris CLI/API resmi untuk mengatur CORS bucket. Jangan mengaktifkan Public Access sebagai pengganti CORS.

## 4. Google Cloud Console

### OAuth

Pastikan OAuth Client bertipe Web application dan memuat:

- Authorized JavaScript origin: `https://cloud-apps.vercel.app`
- Authorized redirect URI: `https://cloud-apps.vercel.app/api/google/drive/callback`

Pada Google Auth Platform:

- User type: External.
- Saat tahap pengujian, Publishing status: Testing.
- Tambahkan setiap Gmail penguji di Test users.
- Data Access scopes yang dipakai:
  - `https://www.googleapis.com/auth/drive.file`
  - `https://www.googleapis.com/auth/photospicker.mediaitems.readonly`

Aktifkan Google Drive API, Google Picker API, dan Google Photos Picker API pada project yang sama. API key Picker dibatasi ke Website origins `https://cloud-apps.vercel.app/*` dan `https://docs.google.com/*`, serta hanya API yang dibutuhkan.

Untuk aplikasi External dalam mode Testing, Google membatasi hingga 100 test users. Otorisasi test user dan refresh token yang dihasilkan dalam mode Testing akan kedaluwarsa setelah tujuh hari; penguji mungkin perlu menghubungkan ulang akun. Sebelum membuka aplikasi kepada publik, periksa Google OAuth verification requirements, khususnya scope sensitif Google Photos.

## 5. Cara kerja penyimpanan

### Aura Storage (Tigris, jika diaktifkan)

- Upload foto/video biasa meminta presigned PUT URL dari backend Vercel.
- Object key dimulai dengan UUID pemilik, sehingga jalur antar pengguna terpisah.
- Browser mengunggah langsung ke bucket Private.
- Backend hanya membuat presigned GET URL setelah memeriksa bahwa baris `photos` dimiliki pengguna dan `bucket_id='tigris'`.
- Penghapusan dan pembersihan sampah menggunakan kredensial server.
- Batas aplikasi saat ini: 100 MB per file untuk jalur upload hybrid. Ini batas implementasi aplikasi, bukan jaminan batas provider.

### Google Drive pribadi

- Pengguna menghubungkan akun Google melalui OAuth.
- Refresh token disimpan terenkripsi AES-256-GCM pada tabel `google_connections`.
- Access token berumur pendek diberikan ke browser hanya ketika dibutuhkan untuk Picker atau upload.
- Pengguna dapat memilih file dari Drive (metadata dicatat Cloud-in) atau mengunggah file dari perangkat langsung ke Drive.
- Batas upload melalui antarmuka Cloud-in saat ini 100 MB per file.
- File tetap berada di Google Drive. Menghapus metadata di Cloud-in tidak menghapus file Google Drive.

### Google Photos

- Pengguna memilih foto/video melalui Google Photos Picker; aplikasi tidak mendapat akses bebas ke seluruh galeri.
- File pilihan disalin ke Aura Storage: Tigris jika diaktifkan, atau Supabase Storage jika Tigris belum aktif.
- File asli pada Google Photos tidak dihapus.
- URL media dari Picker bersifat sementara (sekitar 60 menit). Aplikasi mengambil byte file segera setelah pengguna menyelesaikan pemilihan dan tidak menyimpan URL sementara sebagai URL permanen.
- Batas import melalui antarmuka Cloud-in saat ini 100 MB per file.

### Private Vault dan file lama

Private Vault tetap menggunakan bucket Supabase `cloud-media` dan enkripsi browser yang sudah ada. File lama tetap memakai `bucket_id` masing-masing. Jangan memindahkan file terenkripsi ke Tigris dan jangan mengubah `bucket_id` pada baris lama secara manual.

## 6. Deployment

Setelah SQL migration, environment, dan CORS siap:

1. Pastikan semua environment variable diset pada Production.
2. Jalankan deployment baru dari repository yang sudah diperbarui.
3. Tunggu build/deployment Vercel selesai.
4. Muat ulang website agar service worker versi baru terpasang.
5. Login dengan akun Admin yang sudah ada.
6. Uji Google Drive dan Google Photos saat masih dalam mode Testing dengan Gmail yang sudah didaftarkan sebagai test user.
7. Uji Tigris terlebih dahulu dengan satu file nonpenting hanya setelah `TIGRIS_ENABLED=true` dan CORS siap.

## 7. Checklist uji penerimaan

Lakukan dengan file uji yang tidak penting:

- [ ] Login Supabase lama masih berhasil.
- [ ] Catatan lama dan media lama masih tampil.
- [ ] Private Vault lama dapat dibuka dan didekripsi.
- [ ] Koneksi Google berhasil dan email yang terhubung sesuai.
- [ ] Google Picker dapat memilih satu file Drive.
- [ ] Upload file kecil ke Google Drive berhasil dan file terbuka di Drive.
- [ ] Putuskan koneksi Google menghapus koneksi tersimpan, bukan file Google Drive.
- [ ] Google Photos Picker dapat memilih satu foto dan satu video.
- [ ] File yang diimpor terlihat pada galeri Cloud-in.
- [ ] Dengan Tigris aktif, upload foto/video baru ke Tigris berhasil.
- [ ] File Tigris dapat dipratinjau, diunduh, dipindahkan ke sampah, dipulihkan, dan dihapus permanen.
- [ ] File lama Supabase masih dapat dipratinjau dan diunduh.
- [ ] File Private Vault tetap memakai Supabase Storage.
- [ ] Vercel Logs tidak menampilkan token, API secret, atau kredensial.

Pemeriksaan lokal pada source tidak bisa menggantikan tes langsung pada akun Supabase, Google, Tigris, dan Vercel milik pemilik aplikasi. Jangan anggap integrasi cloud lulus sebelum checklist live di atas dijalankan.
