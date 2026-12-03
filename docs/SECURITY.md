# Model keamanan Cloud-in

## Authentication dan repository

- Supabase Auth memeriksa email dan password.
- Browser menerima Project URL dan publishable key. Publishable/anon key memang bukan secret.
- Service-role key, database password, dan Cron secret hanya berada pada Vercel server environment.
- Repository GitHub berisi source code frontend. Source code client yang dideploy tidak dapat disembunyikan dari pemilik repository; keamanan tidak bergantung pada menyembunyikan fungsi login.

## Database dan Storage

- Tabel `notes`, `note_attachments`, `albums`, `photos`, dan `private_vault_settings` menggunakan RLS.
- Kebijakan tabel membatasi akses berdasarkan `owner_id = auth.uid()`.
- Bucket Storage private. Object path diawali ID pemilik (`auth.uid()`), lalu policy memvalidasi folder pertama.
- Hindari membuat bucket media menjadi public.

## Private Vault

- Kunci acak 256-bit dibuat di browser menggunakan Web Crypto.
- File dienkripsi dengan AES-GCM sebelum upload.
- Kunci file tidak disimpan mentah. PIN/password/pola dan jawaban pemulihan diproses melalui PBKDF2 (SHA-256, 310.000 iterasi) untuk membungkus kunci acak.
- Supabase menyimpan salt, IV, dan hasil wrapped-key; bukan PIN, password, atau jawaban pemulihan mentah.
- Saat keluar dari ruang pribadi atau logout, kunci dan object URL sementara dibersihkan dari state aplikasi.
- Isi media terenkripsi, tetapi metadata (nama file, tanggal, ukuran, MIME type, dan hubungan album) tetap terlihat pada database bagi pemilik akun dan administrator project.
- Kehilangan kunci serta jawaban pemulihan berarti file terenkripsi tidak dapat dipulihkan. Pemulihan tidak memakai master key tersembunyi.

## Sampah otomatis

- Item yang dihapus mendapat timestamp `deleted_at` dan tetap dapat dipulihkan selama 30 hari.
- Vercel Cron memanggil `/api/purge-trash` sekali sehari.
- Endpoint mengharuskan `Authorization: Bearer CRON_SECRET` dan memakai `SUPABASE_SERVICE_ROLE_KEY` di server.
- Jangan menaruh `CRON_SECRET` atau service-role key pada `assets/`, HTML, local storage, atau repository.

## Batasan dan pertimbangan

- Ikon gembok atau tampilan tersembunyi bukan enkripsi; yang melindungi konten adalah enkripsi client-side sebelum upload.
- Saran file terbesar pada dashboard adalah heuristik berbasis ukuran file, bukan analisis isi foto dengan model AI.
- Kuota penyimpanan pada UI adalah kapasitas tampilan yang dikonfigurasi pengguna, bukan sumber otoritatif kuota provider.
- Gunakan HTTPS. Web Crypto dan PWA installability membutuhkan secure context (localhost untuk pengembangan atau HTTPS untuk produksi).
- Review RLS dan Storage policies setelah mengubah skema atau menambah tabel.
