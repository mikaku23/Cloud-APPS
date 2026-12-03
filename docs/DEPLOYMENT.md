# Setup Supabase, GitHub, dan Vercel

## A. Buat project Supabase

1. Buka [Supabase Dashboard](https://supabase.com/dashboard), lalu buat project baru.
2. Tunggu sampai status project siap.
3. Masuk ke **SQL Editor → New query**.
4. Buka file `supabase/schema.sql` di VS Code, salin seluruh isinya, tempel ke SQL Editor, lalu tekan **Run**.
5. Pastikan tabel `notes`, `note_attachments`, dan `photos` muncul di Table Editor.
6. Buka **Storage** dan pastikan bucket `cloud-photos` serta `note-attachments` tersedia. Keduanya harus Private, bukan Public.

Schema membuat RLS, policy tabel, policy Storage, trigger `updated_at`, serta RPC `get_photo_days()` untuk ringkasan galeri harian.

## B. Buat satu akun Admin

1. Buka **Authentication → Users**.
2. Pilih **Add user** / **Create new user**.
3. Masukkan email Admin dan password kuat. Simpan password secara aman; jangan masukkan ke file proyek.
4. Bila tersedia, aktifkan status email confirmed untuk akun Admin yang dibuat manual.
5. Buka **Authentication → Settings → User Signups** lalu nonaktifkan **Enable new user signups**.
6. (Opsional) Jalankan `supabase/activate-admin.sql` untuk memeriksa identitas yang sudah dibuat.

Aplikasi tidak memiliki menu daftar akun. User yang dapat login hanyalah akun Auth yang sudah dibuat oleh pemilik project.

## C. Konfigurasi Vercel

1. Push folder `aura-cloud` ke repository GitHub baru.
2. Buka [Vercel Dashboard](https://vercel.com/dashboard) → **Add New → Project**.
3. Import repository tersebut. Framework preset: **Other**.
4. Root Directory harus menunjuk ke folder yang berisi `index.html`, `api/`, dan `vercel.json`.
5. Build Command dan Output Directory boleh dibiarkan kosong/default; frontend tidak membutuhkan proses build.
6. Buka **Project Settings → Environment Variables** dan tambahkan:

   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | Project URL dari Supabase → Project Settings → API |
   | `SUPABASE_PUBLISHABLE_KEY` | Publishable key (atau legacy anon key) dari Supabase → Project Settings → API |

7. Pilih environment Production, Preview, dan Development sesuai kebutuhan. Klik Save.
8. Jalankan Deploy / Redeploy agar function membaca environment variable terbaru.

`/api/config` mengirim kedua nilai tersebut ke browser. Publishable/anon key bukan secret; RLS adalah lapisan keamanan yang wajib.

## D. Konfigurasi URL Auth

Pada Supabase Dashboard buka **Authentication → URL Configuration**.

- Site URL: domain produksi Vercel, misalnya `https://nama-project.vercel.app`.
- Redirect URLs: tambahkan domain produksi dan URL preview/local yang memang digunakan, misalnya `https://nama-project.vercel.app/**` dan `http://localhost:5500/**`.

Sesuaikan domain dengan alamat aktual project. Jangan menyalin contoh URL secara mentah.

## E. Pengujian setelah deploy

1. Buka URL Vercel. Halaman login AURA harus tampil.
2. Login menggunakan akun Admin yang dibuat di Supabase.
3. Buat catatan baru, ketik teks, lampirkan gambar, tutup, lalu buka kembali. Pastikan draf tersimpan.
4. Klik Simpan catatan, sematkan, arsipkan, pulihkan dari Sampah, lalu uji hapus permanen menggunakan data uji.
5. Unggah satu foto, kemudian pilih beberapa foto sekaligus.
6. Pastikan foto dikelompokkan berdasarkan tanggal dan sampul harian menumpuk maksimal tiga foto.
7. Buka satu hari, pilih beberapa foto, klik Konfirmasi, dan uji unduh ZIP.
8. Kembali ke semua hari, pilih lebih dari satu hari, lalu uji unduh ZIP untuk semua foto hari tersebut.
9. Coba pada Chrome desktop, Chrome Android, tablet, serta mode portrait/landscape.
10. Pastikan browser private/incognito meminta login dan tidak menampilkan data sebelum autentikasi.

## F. Local development

```bash
cp assets/js/config.local.example.js assets/js/config.local.js
```

Isi Supabase URL dan publishable/anon key di `assets/js/config.local.js`, lalu jalankan:

```bash
python -m http.server 5500
```

Buka `http://localhost:5500`. File `config.local.js` diabaikan Git.

## G. Update project

```bash
git add .
git commit -m "feat: update AURA Cloud"
git push
```

Vercel akan membuat deployment baru dari branch yang terhubung.
