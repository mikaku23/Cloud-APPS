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
- Endpoint mengharuskan `Authorization: Bearer CRON_SECRET` dan memakai `SUPABASE_SECRET_KEY` di server.
- Jangan menaruh `CRON_SECRET` atau service-role key pada `assets/`, HTML, local storage, atau repository.

## Batasan dan pertimbangan

- Ikon gembok atau tampilan tersembunyi bukan enkripsi; yang melindungi konten adalah enkripsi client-side sebelum upload.
- Saran file terbesar pada dashboard adalah heuristik berbasis ukuran file, bukan analisis isi foto dengan model AI.
- Kuota penyimpanan pada UI adalah kapasitas tampilan yang dikonfigurasi pengguna, bukan sumber otoritatif kuota provider.
- Gunakan HTTPS. Web Crypto dan PWA installability membutuhkan secure context (localhost untuk pengembangan atau HTTPS untuk produksi).
- Review RLS dan Storage policies setelah mengubah skema atau menambah tabel.

## Vault v1.6

Private Vault memisahkan data media terenkripsi dari galeri biasa. Upload pribadi dan tindakan **Jadikan pribadi** mengenkripsi byte file memakai AES-GCM di browser, dan mengenkripsi metadata nama file/MIME/tanggal memakai AES-GCM dengan kunci Vault. Database menyimpan nama generik `File pribadi`, MIME generik `application/octet-stream`, ukuran/jenis media untuk statistik, serta tanggal masuk ke Vault (bukan tanggal pengambilan asli); nama file, MIME asli, dan tanggal pengambilan asli berada dalam metadata ciphertext. Normal gallery RPC dan query harian secara eksplisit memfilter `is_encrypted = false`; Vault memfilter `is_encrypted = true`. RLS tetap membatasi semua row/storage object ke owner akun. Jangan menganggap enkripsi client-side menggantikan backup kunci pemulihan: kehilangan PIN/password/pola dan jawaban pemulihan dapat membuat file tidak dapat dibuka.


## Private Vault retention boundary

Encrypted media and encrypted albums are excluded from the ordinary Archive/Trash views and from the automatic 30-day public Trash cleanup. The Vault context menus do not offer ordinary Archive/Trash actions for encrypted items, preventing private items from becoming hidden outside the Vault. The global Danger Zone remains an explicit account-wide deletion action.


## Keuangan dan Asisten AI v1.8

- Tabel keuangan menggunakan RLS owner-scoped. Pemasukan, pengeluaran, transfer, penyesuaian saldo, dan pembalikan transaksi dilakukan melalui RPC database yang memeriksa `auth.uid()` dan mengunci baris dompet saat memperbarui saldo.
- Kunci OpenRouter (`OPENROUTER_API_KEY`) hanya dibaca oleh `api/assistant.js` dari Environment Variables Vercel. Browser hanya mengirim prompt, konteks aplikasi yang relevan, dan access token Supabase untuk diverifikasi.
- AI menerima metadata/angka yang diperlukan untuk pertanyaan. Aplikasi tidak mengirim konten Private Vault, PIN, password, token, API key, atau kredensial. Pencarian catatan yang sensitif dibatasi secara lokal.
- AI tidak memiliki kewenangan untuk menyimpan transaksi, memindahkan saldo, mengubah anggaran, atau menghapus file. Operasi tersebut tetap memerlukan kontrol aplikasi dan konfirmasi pengguna.
- Smart Cleanup menganalisis metadata nama/ukuran/jenis/tanggal/status file dan ukuran teks/lampiran catatan. File aktif yang disarankan ditampilkan sebagai pilihan; hanya item yang dipilih dan dikonfirmasi pengguna yang dipindahkan ke Sampah.
- Data judul/nama file atau catatan pengguna diperlakukan sebagai data tidak tepercaya, bukan instruksi sistem. Backend memberi batas ukuran prompt/konteks dan memverifikasi sesi sebelum menghubungi OpenRouter.
