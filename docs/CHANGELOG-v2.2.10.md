# Cloud-in v2.2.10

## Perbaikan startup dan status grafik

- Dashboard/workspace dirender segera setelah sesi akun tervalidasi; pembacaan Catatan, Media, Album, Vault, statistik, perangkat, pemeliharaan Sampah, dan antrean offline tetap dijalankan sebagai pekerjaan latar dengan deadline per tugas.
- Permintaan sumber grafik mempunyai deadline dan pembatalan melalui AbortSignal agar satu query yang macet tidak menahan pembacaan lainnya.
- Status grafik kini membedakan kondisi sedang mengambil data, menampilkan snapshot lama sambil diperbarui, offline, sumber sebagian gagal, dan data cloud yang berhasil tersinkron.
- Tampilan kosong grafik tidak lagi mengklaim data Supabase telah tersinkron sebelum ada hasil pembacaan.
- Cache grafik memakai namespace rilis baru dan tetap dapat membaca snapshot versi sebelumnya.

## Database dan konfigurasi

Tidak ada perubahan skema database, SQL migration, atau environment variable.

## Verifikasi

Lulus pemeriksaan sintaks, pemeriksaan statis dan simulasi browser Chromium dengan Supabase yang sengaja dibuat tidak merespons. Dashboard harus tetap terbuka tanpa menunggu query data. Uji produksi ke Supabase/Vercel tetap dilakukan pada proyek pemilik setelah deployment.
