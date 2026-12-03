# Security model

## Apa yang boleh tampil di browser

`SUPABASE_URL` dan Supabase **publishable key / legacy anon key** memang dirancang untuk dipakai oleh aplikasi browser. Keduanya bukan pengganti aturan akses. Keamanan AURA Cloud berasal dari:

- Supabase Auth untuk verifikasi email dan password.
- Row Level Security (RLS) pada tabel `notes`, `note_attachments`, dan `photos`.
- Private Storage buckets `cloud-photos` dan `note-attachments`.
- Storage policies yang mewajibkan folder pertama pada object path sama dengan `auth.uid()`.
- Tidak ada fitur Sign Up di UI; pemilik membuat akun secara manual dari Supabase Dashboard dan menonaktifkan public sign-ups.

Setiap query tabel dan object Storage berjalan dengan session token user. Pengguna hanya bisa melihat, mengubah, atau menghapus row/object miliknya sendiri.

## Apa yang tidak boleh masuk GitHub atau browser

Jangan pernah memasukkan hal berikut ke GitHub, HTML, CSS, JavaScript browser, atau file ZIP:

- Supabase `service_role` key / secret API key.
- Password database Supabase.
- Password Admin.
- Token akses pribadi atau kredensial lain.

AURA Cloud tidak memerlukan service-role key pada frontend maupun Vercel Function. API `/api/config` hanya mengirim URL dan publishable key.

## Tentang source code autentikasi yang ingin disembunyikan

Kode yang dibutuhkan untuk menjalankan aplikasi dari repository GitHub tetap merupakan source code repository dan dapat dilihat oleh pemilik/kolaborator repository. Menyimpan satu file auth di luar GitHub tetapi tetap meminta Vercel membangun aplikasi hanya dari repository yang sama bukan cara untuk menyembunyikan source code tersebut.

AURA Cloud menghindari penyimpanan logika verifikasi password buatan sendiri. Proses kredensial ditangani oleh layanan Supabase Auth; frontend hanya memanggil `signInWithPassword`, dan RLS memeriksa session user di sisi Supabase. Kode pemanggilnya tetap terlihat, tetapi tidak berisi password atau secret. Bila di kemudian hari ada algoritma bisnis server-side yang memang harus rahasia, letakkan pada Supabase Edge Function/backend di repository privat terpisah, bukan pada frontend.

## Pengamanan operasional

1. Matikan public sign-ups.
2. Gunakan satu akun Admin dengan password unik dan kuat.
3. Aktifkan MFA pada akun Supabase bila tersedia dan sesuai kebutuhan.
4. Jangan pernah menonaktifkan RLS di tabel atau bucket.
5. Jangan menjadikan bucket foto/attachment public.
6. Bila pernah terlanjur mengunggah secret ke Git, rotasi secret tersebut; menghapus file pada commit terbaru tidak menghapus riwayat Git.
7. Atur redirect URL Auth Supabase agar mencakup domain Vercel dan localhost yang dipakai untuk pengujian.

## Batasan versi awal

- Offline hanya menyimpan app shell. Data, autentikasi, unggah, dan unduh membutuhkan koneksi internet.
- ZIP dibuat di browser agar tidak membutuhkan service-role key. Untuk koleksi sangat besar, proses ini memakai memori perangkat; unduhan per album besar lebih aman dilakukan dalam beberapa kelompok.
- Tanggal foto memakai EXIF jika dapat dibaca. Jika tidak ada/tidak didukung, waktu modifikasi file digunakan sebagai fallback. AURA tidak mengklaim tanggal tersebut pasti merupakan tanggal pengambilan kamera.
- Bucket punya batas 50 MB per foto dan 25 MB per lampiran pada schema default.
