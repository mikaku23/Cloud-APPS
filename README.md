# AURA Cloud

**AURA Cloud** adalah cloud pribadi dengan akses Admin, dibuat sebagai web app responsif dan dapat dipasang dari Chrome (PWA). Versi awal berfokus pada dua modul utama: **Catatan** dan **Galeri Foto**.

## Fitur versi awal

### Catatan
- Catatan teks dengan editor sederhana: bold, italic, underline, daftar, dan kutipan.
- Draf otomatis tersimpan saat mengetik; tombol **Simpan catatan** mengubah draf menjadi catatan selesai.
- Lampiran gambar dan file pada catatan; gambar yang ditempel lewat clipboard juga dapat diunggah.
- Pin, arsip, pencarian, mode grid/list, pengurutan, Sampah, pulihkan, dan hapus permanen.

### Galeri Foto
- Pilih satu foto atau banyak foto sekaligus; mendukung drag-and-drop pada dialog unggah.
- Tanggal foto dibaca dari EXIF bila tersedia. Jika tidak tersedia, aplikasi memakai waktu modifikasi file sebagai fallback.
- Tampilan utama dikelompokkan berdasarkan hari. Sampul hari menumpuk maksimal tiga foto terbaru (sesuai `galery konsep.pdf`, halaman 1).
- Membuka satu hari menampilkan seluruh foto pada hari tersebut dalam grid (sesuai `galery konsep.pdf`, halaman 2).
- Detail foto, navigasi foto sebelumnya/berikutnya, hapus, unduh satu foto, dan muat foto selanjutnya.
- Unduh banyak foto dengan memilih hari atau foto, konfirmasi jumlah/tanggal, progres unduhan, dan arsip ZIP.

### UI dan perangkat
- Tema terang dan gelap dengan palet biru-sian, biru, dan violet yang meneruskan warna website MINI POS Project Control.
- Liquid Glass untuk panel, tombol, kartu, menu, dock, dan dialog; tombol/kartu memiliki respons tekan dan efek spring.
- Dock navigasi mobile, sidebar desktop/tablet, safe-area untuk iPhone/Android, serta layout adaptif.
- PWA manifest + service worker agar bisa dipasang dari Chrome. Data cloud tetap memerlukan koneksi internet.

## Teknologi

- Frontend: HTML, CSS, JavaScript ES modules (tanpa bundler/build step).
- Authentication, database, dan file storage: Supabase Auth, PostgreSQL, Supabase Storage, RLS.
- Hosting: Vercel static hosting + satu Serverless Function publik untuk mengirim konfigurasi Supabase yang memang bersifat publishable.
- ZIP: JSZip dimuat saat diperlukan. EXIF parser dimuat saat proses unggah.

## Struktur proyek

```text
aura-cloud/
├── api/
│   └── config.js                 # Mengirim URL + publishable key ke frontend
├── assets/
│   ├── css/app.css               # Tema, Liquid Glass, responsive UI
│   ├── icons/aura-mark.svg       # Logo AURA
│   └── js/
│       ├── app.js                # Login client, catatan, galeri, upload/download
│       ├── config.js             # Load config dari Vercel API atau config lokal
│       └── config.local.example.js
├── docs/
│   ├── DEPLOYMENT.md
│   └── SECURITY.md
├── supabase/
│   ├── schema.sql                # Tabel, RLS, bucket private, fungsi ringkasan galeri
│   └── activate-admin.sql        # Instruksi/validasi pembuatan akun Admin
├── index.html
├── manifest.webmanifest
├── sw.js
├── vercel.json
└── .gitignore
```

## Quick start

1. Buat project baru di Supabase.
2. Jalankan seluruh `supabase/schema.sql` melalui **SQL Editor**.
3. Buka **Authentication → Users**, lalu buat satu akun Admin menggunakan email dan password yang kuat.
4. Di **Authentication → Settings → User Signups**, nonaktifkan pendaftaran publik.
5. Di Vercel, set environment variables berikut:

   - `SUPABASE_URL` = Project URL Supabase.
   - `SUPABASE_PUBLISHABLE_KEY` = Publishable key (atau legacy anon key) Supabase.

6. Push folder proyek ke GitHub, import repository di Vercel, lalu Deploy.
7. Buka domain Vercel dan login menggunakan akun Admin yang dibuat di Supabase.

Panduan lengkap: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Local preview

Cara paling mudah untuk uji UI tanpa Supabase adalah dengan menyiapkan konfigurasi lokal:

```bash
cp assets/js/config.local.example.js assets/js/config.local.js
```

Isi `url` dan `anonKey` pada `assets/js/config.local.js`, lalu jalankan server:

```bash
python -m http.server 5500
```

Buka `http://localhost:5500`. File `config.local.js` sudah masuk `.gitignore` sehingga tidak ikut terunggah ke GitHub.

> Untuk preview tanpa kredensial Supabase, login dan operasi data tidak dapat digunakan. Aplikasi tidak menyediakan akun demo atau password bawaan.

## Pemeriksaan kode

```bash
npm run check
```

Tidak ada langkah build karena frontend menggunakan modul browser langsung. Lihat `docs/SECURITY.md` untuk batasan source code dan praktik penyimpanan rahasia.
