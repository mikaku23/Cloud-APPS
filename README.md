# Cloud-in — Personal Cloud

Cloud-in adalah personal cloud berbasis web yang dapat dipasang dari Chrome (PWA). Versi ini berfokus pada dua ruang utama: **Catatan** dan **Foto & Video**, dengan Supabase sebagai layanan autentikasi dan database. Penyimpanan hybrid dapat menggunakan Supabase Storage sebagai fallback, Tigris untuk Aura Storage (opt-in), Google Drive pribadi, dan Google Photos Picker.

## Fitur utama

- Login admin menggunakan Supabase Auth; pendaftaran publik dapat dimatikan.
- Catatan: auto-save, draf, pinned, lampiran, arsip, sampah, pencarian, dan tampilan grid/daftar.
- Media: album Foto dan Video dibuat otomatis, album tambahan, unggah banyak file, kelompok per tanggal, sampul tumpuk maksimal tiga media terbaru, detail, pinned, arsip, dan sampah.
- Unduh satu file atau pilihan banyak foto/video sebagai ZIP dengan indikator progres.
- Hybrid Storage: Tigris (opt-in), koneksi Google Drive pribadi, upload Drive, Google Picker, dan import foto/video terpilih dari Google Photos.
- Menu tahan/geser pada sidebar dan dock mobile; tahan kartu untuk menu konteks.
- Ruang Pribadi: album yang dienkripsi di browser memakai Web Crypto AES-GCM. PIN/password/pola hanya digunakan untuk membuka kunci lokal.
- Dashboard penyimpanan, saran file terbesar, pengaturan tema/perangkat, tes koneksi, dan Danger Zone.
- Sampah dibersihkan setelah 30 hari melalui Vercel Cron (perlu environment variables server-only).
- PWA: ikon Cloud-in, splash screen, offline cache untuk shell statis, dan instalasi dari Chrome.

## Stack

- Frontend: HTML, CSS, JavaScript ES Modules.
- Auth / database / metadata: Supabase.
- Object storage: Supabase Storage (file lama dan Private Vault), Tigris (opsional), serta Google Drive/Photos melalui OAuth.
- Hosting dan API backend: Vercel Serverless Functions.
- ZIP: JSZip dimuat saat diperlukan.
- Enkripsi ruang pribadi: Web Crypto API (AES-GCM + PBKDF2).

## Struktur penting

```text
api/
  config.js                # hanya mengirim konfigurasi publik ke browser
  google/                  # OAuth Drive dan Google Photos Picker API
  storage/tigris/          # API presigned URL dan penghapusan Tigris
  _lib/                    # autentikasi server, OAuth, enkripsi token, SigV4
  purge-trash.js           # Cron; memakai service-role key di server saja
assets/
  css/app.css
  js/app.js
  js/config.js
  icons/cloudin-*.png
supabase/
  schema.sql               # skema inti Cloud-in
  hybrid-storage.sql       # migrasi tambahan untuk Google dan metadata hybrid
index.html
manifest.webmanifest
sw.js
vercel.json
```

## Menjalankan lokal

1. Buat project Supabase.
2. Jalankan seluruh `supabase/schema.sql` melalui SQL Editor.
3. Buat akun Admin pada **Authentication → Users**. Matikan pendaftaran publik pada Authentication settings.
4. Salin URL project dan publishable key ke Environment Variables Vercel; untuk lokal, gunakan `assets/js/config.local.example.js` sebagai contoh dan simpan konfigurasi lokal di `assets/js/config.local.js` (file ini diabaikan Git).
5. Jalankan server statis dari root project, misalnya `npx serve .` atau `python -m http.server 8000`.

## Environment Variables Vercel

| Nama | Tempat digunakan | Sensitivitas |
|---|---|---|
| `SUPABASE_URL` | API config dan Cron | URL project |
| `SUPABASE_PUBLISHABLE_KEY` | API config | Public/publishable; dilindungi RLS |
| `SUPABASE_SERVICE_ROLE_KEY` | Hanya `/api/purge-trash` | **Secret key `sb_secret_...` (disarankan) atau legacy `service_role`; server-only** |
| `CRON_SECRET` | Cron dan penandatanganan OAuth state | **Rahasia server-only** |
| `GOOGLE_DRIVE_CLIENT_ID` | OAuth Google | Client ID |
| `GOOGLE_DRIVE_CLIENT_SECRET` | OAuth backend | **Server-only** |
| `GOOGLE_TOKEN_ENCRYPTION_KEY` | Enkripsi refresh token Google | **Server-only; jangan diubah setelah digunakan** |
| `GOOGLE_PICKER_API_KEY` | Google Picker | API key publik yang harus dibatasi |
| `GOOGLE_CLOUD_PROJECT_NUMBER` | Google Picker | Project Number |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Tigris backend | **Server-only** |
| `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `TIGRIS_BUCKET` | Tigris backend | Konfigurasi storage |
| `TIGRIS_ENABLED` | Memilih upload Tigris atau fallback Supabase | `false` sampai tes/CORS/ketentuan layanan siap |

Jangan membuat variabel `SUPABASE_SERVICE_ROLE_KEY` tersedia pada client bundle, jangan menaruh nilainya pada file JavaScript, dan jangan commit `.env` atau `assets/js/config.local.js`.

## Deploy

Ikuti langkah terperinci pada [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md). Untuk aktivasi Google/Tigris, ikuti juga [`docs/HYBRID-STORAGE.md`](docs/HYBRID-STORAGE.md). Setelah deployment HTTPS, buka domain melalui Chrome → menu ⋮ → **Install app / Tambahkan ke layar utama**.

## Keamanan dan batasan penting

- Seluruh tabel utama memakai Row Level Security (RLS) berdasarkan `auth.uid()`.
- Bucket `cloud-media`, `cloud-photos`, dan `note-attachments` bersifat private.
- Publishable key (`sb_publishable_...`) memang boleh terlihat di browser; gunakan Secret key (`sb_secret_...`) hanya di server. Key lama `anon` dan `service_role` tetap dapat dipakai selama masih aktif. Keselamatan data bergantung pada Auth, RLS, dan kebijakan Storage.
- Private Vault mengenkripsi **isi file** sebelum upload. Metadata seperti nama file, MIME type, ukuran, dan tanggal masih tersimpan pada database. Jangan kehilangan PIN/password/pola sekaligus jawaban pemulihan: server tidak menyimpan kunci mentah untuk memulihkan file.
- Bar penyimpanan menggunakan kapasitas tampilan yang kamu pilih. Kuota paket dan pemakaian resmi Supabase tidak dapat dibaca dari publishable key; cocokkan angka kapasitas pada Settings dengan kuota paketmu.
- Saran “file terbesar” adalah analisis lokal berbasis ukuran, bukan model AI eksternal.
- Cron penghapusan 30 hari aktif setelah `SUPABASE_SERVICE_ROLE_KEY` dan `CRON_SECRET` diisi pada Vercel. Cron berjalan sekali sehari; item yang melewati 30 hari akan dibersihkan pada siklus terjadwal berikutnya.
- Batas unggah per file pada bucket baru adalah 100 MB. Sesuaikan pada skema Supabase jika dibutuhkan dan didukung paket project.

## Pemeriksaan lokal

```bash
npm run check
```

Lihat [`TEST-REPORT.md`](TEST-REPORT.md) untuk daftar pemeriksaan lokal dan hal yang tetap perlu diuji terhadap project Supabase, Google, Tigris, dan Vercel milikmu.
