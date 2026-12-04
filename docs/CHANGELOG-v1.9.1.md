# Cloud-in v1.9.1

## Identitas & navigasi
- Menggunakan gambar awan liquid yang diberikan pemilik sebagai ikon aplikasi 192/512.
- Favicon dibuat berbentuk lingkaran dengan alpha transparan di luar lingkaran.
- Dock mobile menjadi Dashboard, Menu, Tambah, Pinned, Lainnya.
- Sidebar memisahkan Ruang Kerja dan Pengelolaan; Penyimpanan masuk ke Pengelolaan.
- Menu Menu menampilkan Catatan, Foto/Video, Keuangan, dan Asisten AI.
- Menu Lainnya menambahkan Enkripsi, Pengaturan Keuangan, dan Language.
- Halaman terakhir dipulihkan setelah refresh, dengan Dashboard sebagai default awal.

## Interaksi & animasi
- Context menu memakai anchor transform dan animasi suction saat membuka/menutup.
- Tap di luar hasil AI mengembalikan kartu ke notifikasi ringkas; klik notifikasi membuka kembali panel.
- Tombol Pilih topbar tetap dapat diakses saat panel hasil AI terbuka.
- prefers-reduced-motion dihormati untuk animasi yang lebih sederhana.

## AI & mobile
- Hasil Smart Cleanup menjadi floating glass card, bukan panel panjang di bawah halaman.
- Tinggi jendela chat disesuaikan pada viewport mobile dan layar pendek agar composer tidak tertutup dock.

## Database / deployment
- Tidak ada perubahan skema database pada versi ini.
- Tidak perlu menjalankan migrasi SQL baru.
- Tidak ada Environment Variable baru.
- Cache PWA dinaikkan ke `cloudin-shell-v14`; URL aset memakai `v=1.9.1`.

## Verifikasi
- `node --check` untuk source JavaScript.
- `npm run check`: 141 pemeriksaan lokal lulus.
- ZIP diuji dengan `ZipFile.testzip()` setelah dikemas dan setelah ekstraksi ulang.
- Autentikasi Supabase, OpenRouter langsung, dan perangkat fisik tetap membutuhkan tes pada deployment pemilik.
