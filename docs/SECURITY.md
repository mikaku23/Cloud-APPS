# Model keamanan Cloud-in

## Authentication dan repository

- Supabase Auth memeriksa email dan password; Google OAuth hanya untuk menghubungkan storage pribadi, bukan mengganti login Cloud-in.
- Browser menerima Project URL dan publishable key. Publishable key memang bukan secret.
- Service-role key, database password, Cron secret, Google OAuth Client Secret, Tigris Secret Access Key, dan Google refresh-token encryption key hanya berada pada Vercel server environment.
- Repository tidak boleh berisi `.env`, `assets/js/config.local.js`, atau credential nyata.

## Database dan Storage

- Tabel `notes`, `note_attachments`, `albums`, `photos`, dan `private_vault_settings` menggunakan RLS.
- Bucket Supabase `cloud-media`, `cloud-photos`, dan `note-attachments` tetap Private.
- Migrasi `hybrid-storage.sql` membuat tabel Google dengan RLS aktif dan mencabut semua akses dari role `anon` serta `authenticated`; akses dilakukan melalui API server setelah verifikasi sesi Supabase.
- Tigris bucket `aura-cloud-files` harus tetap Private. Access Key aplikasi dibatasi ke bucket tersebut dengan role Read-write; jangan gunakan Admin atau All buckets access.
- Presigned URL Tigris hanya berlaku singkat. API sign memeriksa pemilik row `photos` dan awalan UUID pada object path.
- Tigris CORS hanya mengizinkan origin website resmi. CORS bukan pengganti autentikasi dan tidak mengubah bucket menjadi publik.

## Google OAuth

- OAuth Client Secret tidak pernah dikirim oleh `/api/config`.
- OAuth `state` memiliki HMAC dan nonce cookie; callback memvalidasi keduanya sebelum menyimpan koneksi.
- Refresh token Google dienkripsi AES-256-GCM sebelum disimpan pada `google_connections`.
- `GOOGLE_TOKEN_ENCRYPTION_KEY` harus dibuat acak, disimpan server-side, dan dipertahankan. Jangan ubah key setelah token tersimpan tanpa prosedur re-enkripsi.
- Access token Google berumur pendek dan hanya diberikan kepada pengguna yang sudah terautentikasi di Cloud-in untuk menjalankan Picker/Drive upload.
- Google Picker API Key adalah nilai browser yang dapat dibaca pengguna; batasi dengan Website restrictions dan API restrictions di Google Cloud Console.
- Gunakan scope paling kecil yang dibutuhkan: `drive.file` dan `photospicker.mediaitems.readonly`.
- Pengguna secara eksplisit memilih item Google Drive/Photos; aplikasi tidak memperoleh akses menyeluruh ke seluruh Drive/Photos.
- Untuk aplikasi External dalam Testing, akun test dibatasi, dan refresh token dapat kedaluwarsa setelah tujuh hari. Sebelum peluncuran publik, selesaikan persyaratan verifikasi Google untuk scope sensitif.

## Provider dan penghapusan

- File lama tetap memakai bucket dan object path asalnya.
- Private Vault selalu menggunakan Supabase Storage dan AES-GCM sisi browser. Jangan mengaktifkan Tigris untuk file vault terenkripsi.
- File Google Drive tetap berada pada Google Drive. Menghapus metadata di Cloud-in atau memutus koneksi tidak menghapus file Drive.
- Foto/video terpilih dari Google Photos disalin ke Aura Storage. Penghapusan hasil impor di Cloud-in tidak menghapus sumber di Google Photos.
- Jangan menyimpan URL `baseUrl` Google Photos sebagai URL permanen; URL tersebut bersifat sementara.

## Batasan Tigris dan penggunaan publik

Tigris disetel opt-in (`TIGRIS_ENABLED=false` secara default). Ketentuan layanan Tigris memiliki pembatasan penggunaan internal serta penyediaan layanan kepada pihak ketiga. Sebelum menggunakan Tigris untuk produk Cloud-in multi-pengguna/SaaS, minta konfirmasi tertulis bahwa skenario tersebut diizinkan atau pilih provider yang secara eksplisit mengizinkannya.

## Private Vault

- Kunci acak 256-bit dibuat di browser menggunakan Web Crypto.
- File dienkripsi dengan AES-GCM sebelum upload.
- PIN/password/pola dan jawaban pemulihan diproses melalui PBKDF2 (SHA-256, 310.000 iterasi) untuk membungkus kunci acak.
- Supabase menyimpan salt, IV, dan hasil wrapped-key; bukan PIN, password, atau jawaban pemulihan mentah.
- Saat keluar dari ruang pribadi atau logout, kunci dan object URL sementara dibersihkan dari state aplikasi.
- Isi media terenkripsi, tetapi metadata (nama file, tanggal, ukuran, MIME type, dan hubungan album) tetap terlihat pada database.
- Kehilangan kunci serta jawaban pemulihan berarti file terenkripsi tidak dapat dipulihkan. Pemulihan tidak memakai master key tersembunyi.

## Sampah otomatis

- Item yang dihapus mendapat timestamp `deleted_at` dan tetap dapat dipulihkan selama 30 hari.
- Vercel Cron memanggil `/api/purge-trash` sekali sehari.
- Endpoint mengharuskan `Authorization: Bearer CRON_SECRET` dan memakai `SUPABASE_SERVICE_ROLE_KEY` di server.
- Jangan menaruh `CRON_SECRET` atau service-role key pada `assets/`, HTML, local storage, atau repository.

## Catatan batasan

- Ikon gembok atau tampilan tersembunyi bukan enkripsi; yang melindungi konten Private Vault adalah enkripsi client-side sebelum upload.
- Kuota penyimpanan pada UI adalah kapasitas tampilan yang dikonfigurasi pengguna, bukan meter pemakaian provider secara real time. Nilai yang dihitung dari row `photos` adalah metadata pemakaian akun, tidak mencakup objek lain yang mungkin tersisa tanpa row.
- Batas upload melalui alur hybrid saat ini 100 MB per file; ini batas aplikasi, bukan batas provider.
- Gunakan HTTPS. Web Crypto dan PWA installability membutuhkan secure context (localhost untuk pengembangan atau HTTPS untuk produksi).
- Review RLS dan Storage policies setelah mengubah skema atau menambah tabel.
