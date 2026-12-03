# Cloud-in 1.6.1 — Personal Cloud


Cloud-in adalah personal cloud berbasis web yang dapat dipasang dari Chrome (PWA). Versi ini berfokus pada dua ruang utama: **Catatan** dan **Foto & Video**, dengan Supabase sebagai layanan autentikasi, database, dan object storage.

## Catatan versi 1.6.1

- Tombol Pilih berada di topbar tepat sebelum indikator Online.
- Tombol Tambah terpusat di topbar pada Catatan/Draf dan Foto & Video, termasuk Vault.
- Arsip dan Sampah menggunakan kontrol ikon untuk Pulihkan semua dan Hapus permanen.
- Navigasi kembali Album → tumpukan tanggal → detail media mengikuti tingkat halaman sebelumnya.
- Setelah PIN berhasil diverifikasi, aksi menjadikan media/tumpukan/album pribadi dilanjutkan otomatis.
- Tidak ada migrasi SQL tambahan dari v1.6.0.

## Fitur utama

- Login admin menggunakan Supabase Auth; pendaftaran publik dapat dimatikan.
- Catatan: auto-save, draf, pinned, lampiran, arsip, sampah, pencarian, dan tampilan grid/daftar.
- Media: album Foto dan Video dibuat otomatis, album tambahan, unggah banyak file, kelompok per tanggal, sampul tumpuk maksimal tiga media terbaru, detail, pinned, arsip, dan sampah.
- Pilih banyak catatan, media, tumpukan tanggal, atau album; arsipkan, pulihkan, pindahkan ke sampah, atau hapus permanen dengan konfirmasi.
- Unduh satu file atau pilihan banyak foto/video sebagai ZIP dengan indikator progres.
- Menu tahan/geser pada sidebar dan dock mobile; tahan kartu untuk menu konteks.
- Ruang Pribadi: album yang dienkripsi di browser memakai Web Crypto AES-GCM. PIN/password/pola hanya digunakan untuk membuka kunci lokal.
- Dashboard penyimpanan, saran file terbesar, pengaturan tema/perangkat, tes koneksi, dan Danger Zone.
- Sampah dibersihkan setelah 30 hari melalui Vercel Cron (perlu environment variables server-only).
- PWA: ikon Cloud-in, splash screen, offline cache untuk shell statis, dan instalasi dari Chrome.

## Stack

- Frontend: HTML, CSS, JavaScript ES Modules.
- Auth / database / storage: Supabase.
- Hosting: Vercel.
- ZIP: JSZip dimuat saat diperlukan.
- Enkripsi ruang pribadi: Web Crypto API (AES-GCM + PBKDF2).

## Struktur penting

```text
api/
  config.js                # hanya mengirim Supabase URL + publishable key ke browser
  purge-trash.js           # Cron; memakai service-role key di server saja
assets/
  css/app.css
  js/app.js
  js/config.js
  icons/cloudin-*.png
supabase/
  schema.sql               # skema + migrasi untuk project Cloud-in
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
| `SUPABASE_SECRET_KEY` | Hanya `/api/purge-trash` | **Secret key `sb_secret_...`; server-only** |
| `CRON_SECRET` | Hanya `/api/purge-trash` | **Rahasia server-only** |

> Untuk key baru `sb_secret_...`, endpoint server mengirim key melalui header `apikey` saja karena key ini bukan JWT. Nama variabel lama `SUPABASE_SERVICE_ROLE_KEY` tetap didukung untuk deployment lama.

Jangan membuat variabel `SUPABASE_SECRET_KEY` tersedia pada client bundle, jangan menaruh nilainya pada file JavaScript, dan jangan commit `.env` atau `assets/js/config.local.js`.

## Deploy

Ikuti langkah terperinci pada [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md). Setelah deployment HTTPS, buka domain melalui Chrome → menu ⋮ → **Install app / Tambahkan ke layar utama**.

## Keamanan dan batasan penting

- Seluruh tabel utama memakai Row Level Security (RLS) berdasarkan `auth.uid()`.
- Bucket `cloud-media`, `cloud-photos`, dan `note-attachments` bersifat private.
- Publishable key (`sb_publishable_...`) memang boleh terlihat di browser; gunakan Secret key (`sb_secret_...`) hanya di server. Key lama `anon` dan `service_role` tetap dapat dipakai selama masih aktif melalui fallback `SUPABASE_SERVICE_ROLE_KEY`. Keselamatan data bergantung pada Auth, RLS, dan kebijakan Storage.
- Private Vault mengenkripsi **isi file** serta nama file, MIME type, dan tanggal asli sebelum upload. Database tetap menyimpan ukuran file, jenis media, dan waktu saat file masuk ke Vault untuk kebutuhan penyimpanan dan pengelompokan. Jangan kehilangan PIN/password/pola sekaligus jawaban pemulihan: server tidak menyimpan kunci mentah untuk memulihkan file.
- Bar penyimpanan menggunakan kapasitas tampilan yang kamu pilih. Kuota paket dan pemakaian resmi Supabase tidak dapat dibaca dari publishable key; cocokkan angka kapasitas pada Settings dengan kuota paketmu.
- Saran “file terbesar” adalah analisis lokal berbasis ukuran, bukan model AI eksternal.
- Cron penghapusan 30 hari aktif setelah `SUPABASE_SECRET_KEY` dan `CRON_SECRET` diisi pada Vercel. Cron berjalan sekali sehari; item yang melewati 30 hari akan dibersihkan pada siklus terjadwal berikutnya.
- Batas unggah per file pada bucket baru adalah 100 MB. Sesuaikan pada skema Supabase jika dibutuhkan dan didukung paket project.

## Pemeriksaan lokal

```bash
npm run check
```

Lihat [`TEST-REPORT.md`](TEST-REPORT.md) untuk daftar pemeriksaan dan hal yang tetap perlu diuji terhadap project Supabase milikmu.
