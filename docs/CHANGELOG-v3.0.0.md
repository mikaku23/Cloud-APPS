# Cloud-in v3.0.0

## Dashboard Analytics — model hitungan yang konsisten

v3.0.0 mengganti model grafik lama. Grafik tidak lagi menjumlahkan baseline lama secara kumulatif dan tidak menormalisasi setiap garis secara terpisah. Setiap garis menghitung jumlah kejadian pada bucket kalender yang sama.

### Ringkasan utama: lima garis

1. **Foto · Video · Enkripsi** — jumlah item media yang dibuat/masuk ke Vault pada bucket tersebut. Setiap record dihitung satu kali. Perpindahan media lama ke Vault dicatat pada waktu enkripsi dan tidak dihitung lagi sebagai unggahan foto/video.
2. **Catatan** — jumlah catatan yang dibuat pada bucket tersebut.
3. **Backup dibuat** — jumlah backup cloud dari katalog `cloudin_backups` ditambah jumlah ekspor ZIP lokal yang tercatat. Ukuran ZIP/byte tidak dijumlahkan sebagai hitungan.
4. **Arsip · Sampah** — jumlah item yang masuk Arsip, dipulihkan, masuk Sampah, atau dihapus permanen pada bucket tersebut. Setiap transisi/penghapusan adalah satu kejadian.
5. **Transaksi** — jumlah baris riwayat transaksi, termasuk pemasukan, pengeluaran, transfer, dan penyesuaian. Nilai Rupiah tidak digunakan sebagai tinggi garis.

Semua lima garis menggunakan bucket waktu dan sumbu jumlah yang sama. Agar seri dengan jumlah kecil tidak tertutup oleh seri yang jumlahnya jauh lebih besar, posisi visual memakai satu transformasi logaritmik `log1p` yang identik untuk kelima garis. Ini bukan normalisasi per seri: nilai jumlah yang sama selalu berada pada posisi yang sama di semua garis. Angka di kartu ringkasan, legenda, dan tooltip tetap jumlah aktual.

### Penyimpanan dipisahkan dari lima hitungan

Sisa kapasitas penyimpanan ditampilkan sebagai persen (contoh `20%`) pada kartu tren tersendiri. Persen tidak pernah ditambahkan ke jumlah item. Detail **Penyimpanan · Backup** menampilkan dua panel terpisah: persentase sisa kapasitas dan jumlah backup. Persentase memakai kuota aplikasi yang dikonfigurasi; ini bukan klaim tentang kuota aktual seluruh project Supabase. Snapshot hanya disimpan setelah statistik cloud berhasil dibaca, bukan dari perubahan lokal yang belum tersinkron.

### Kalender dan rentang

- Harian: 24 bucket per jam dalam zona `Asia/Jakarta`.
- Mingguan: Minggu–Sabtu mengikuti kalender, bukan rolling 7 hari.
- Bulanan: tanggal 1 sampai akhir bulan.
- Tahunan: Januari–Desember.

Kelima seri selalu menggunakan objek bucket yang sama. Pada pembukaan pertama v3, aplikasi memilih tahun dengan cakupan kelompok aktivitas paling luas, lalu total event sebagai pemecah seri. Setelah pengguna mengubah rentang/tanggal, pilihan tersebut disimpan per akun.

### Jejak aktivitas dan privasi

- Pembuatan media/catatan baru mencatat metadata minimum: ID record, jenis event, dan waktu. Nama file, path Storage, isi catatan, metadata Vault, nominal transaksi, serta isi file pribadi tidak dikirim ke log grafik.
- Record lama yang belum memiliki jejak pembuatan menggunakan `created_at` sebagai fallback.
- Event Arsip/Sampah dan penghapusan permanen memakai `cloudin_activity_logs` yang sudah tersedia pada migrasi v2.0.
- Cache grafik memakai namespace dan schema v3 baru. Data cache v2 lama tidak dicampur dengan model hitungan baru.
- Mode offline memakai snapshot cloud terakhir. Perubahan lokal yang belum berhasil disinkron tidak mengubah grafik.

## Peningkatan lain

- Garis memakai warna, pola dash, dan bentuk marker berbeda agar tetap dapat dibedakan saat titiknya berimpit.
- Setiap seri Ringkasan dapat dibuka ke detail yang sesuai; menu Detail Grafik dan pemilihan garis/legenda berbagi state yang sama.
- Service Worker baru `cloudin-shell-v300` mem-precache modul analitik agar perhitungan grafik tersedia saat offline.
- Metadata backup baru menggunakan versi aplikasi `3.0.0`; format backup tetap kompatibel dengan mekanisme restore merge yang sudah ada.

## Database dan konfigurasi

Tidak ada SQL migration atau environment variable baru untuk v3.0.0. Fitur jejak grafik memakai tabel `cloudin_activity_logs` dan kebijakan RLS yang sudah diperkenalkan sebelumnya.


### Penyempurnaan visual dan diagnosis sumber
- Seri tanpa aktivitas digambar lebih dahulu; seri aktif digambar di lapisan atas agar garis nol tidak menutupi garis yang memiliki data. Marker nol memakai outline transparan dan bentuk marker tetap konsisten terhadap identitas seri.
- Status grafik menampilkan jumlah baris yang berhasil dibaca dari Foto/Video, Catatan, Backup, Keuangan, dan Riwayat aktivitas. Ini membedakan sumber yang benar-benar kosong dari sumber yang gagal dibaca.
- Pengujian memastikan kelima seri menghasilkan titik non-zero ketika masing-masing sumber diberi data, serta Hapus Semua mempertahankan hitungan backup cloud.
