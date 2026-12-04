# Panduan penggunaan Cloud-in

## Navigasi dan interaksi Liquid

- Ketuk menu sidebar/dock untuk berpindah halaman.
- Tekan dan tahan menu untuk membuka menu tindakan cepat.
- Saat masih menahan, geser ke menu lain untuk berpindah dengan efek liquid.
- Tekan dan tahan kartu catatan, media, tumpukan harian, atau album untuk membuka menu konteks.
- Gunakan tombol **Pilih** pada topbar untuk memilih banyak item. Tombol ini berada di sebelah kiri indikator koneksi.
- Tombol **Tambah (+)** pada topbar hanya tampil di Catatan/Draf dan Foto & Video, termasuk Ruang Pribadi.
- Di Arsip hanya tersedia aksi ikon **Pulihkan semua**; di Sampah hanya tersedia aksi ikon **Hapus permanen**. Operasi massal tetap memakai tombol Pilih dan dialog konfirmasi.

## Catatan

- Menu Catatan menampilkan catatan aktif.
- Menu cepat Catatan menyediakan Catatan baru, Draf, Pinned catatan, Arsip, dan Sampah.
- Tahan kartu catatan untuk menjadikannya draf, pinned, diarsipkan, atau dipindahkan ke sampah.
- Lampiran tersimpan pada bucket private `note-attachments`.

## Foto & video

- Secara otomatis tersedia album Foto dan Video. File akan masuk ke album berdasarkan MIME type.
- Tekan Album untuk membuat album tambahan.
- Buka album untuk melihat tumpukan tanggal. Sampul menampilkan maksimal tiga media paling baru pada hari itu. Tombol kembali di bagian atas mengarah ke pustaka album.
- Buka tanggal untuk melihat semua media pada hari tersebut. Tombol kembali mengarah ke album yang sedang dibuka, atau ke pustaka Foto/Video jika tidak sedang berada di album.
- Buka media untuk melihat detail; tombol kembali menutup detail dan kembali ke tumpukan tanggal.
- Tahan satu media untuk Detail, Pinned, Arsip, atau Hapus.
- Tahan tumpukan tanggal untuk Pinned, Arsipkan semua, atau Hapus semua.
- Tahan album untuk mengubah nama, Pinned, Arsip, Enkripsi, atau Hapus.
- Tombol Unduh memungkinkan pemilihan hari pada tampilan tumpukan atau pemilihan file pada tampilan grid. Pilihan dikemas menjadi ZIP.

## Pinned, Arsip, dan Sampah

- Pinned menampilkan catatan serta tumpukan foto/video yang disematkan. Filter bisa memisahkan catatan dan media.
- Menu cepat Pinned menyediakan Pinned catatan, Pinned foto, dan Pinned album.
- Arsip dan Sampah menggabungkan catatan, media tunggal, tumpukan media per album/tanggal, serta album.
- Sampah mempertahankan item hingga 30 hari. Penghapusan permanen dilakukan oleh Vercel Cron harian setelah konfigurasi server lengkap.

## Ruang Pribadi

- Tahan menu Foto & video lalu pilih Pribadi.
- Buat PIN, password, atau pola 3×3 dan pertanyaan/jawaban pemulihan.
- Buat album dengan opsi pribadi atau tahan album biasa lalu pilih Enkripsi.
- File dienkripsi pada perangkat sebelum upload. Saat meninggalkan halaman pribadi, kunci dibersihkan dan akses berikutnya meminta kredensial lagi.
- Bila lupa, gunakan pertanyaan keamanan untuk membuat kredensial baru.
- Simpan kredensial dan jawaban pemulihan dengan aman. Keduanya tidak dapat diambil dari server.

## Penyimpanan dan Pengaturan

- Klik kartu Cloud storage di sidebar untuk melihat rincian ruang.
- Saran file terbesar menampilkan kandidat yang dapat dipindahkan ke sampah. Periksa terlebih dahulu sebelum menghapus.
- Pengaturan menyediakan tema, pratinjau perangkat, keamanan pribadi, kapasitas tampilan, tes koneksi database, logout, dan Danger Zone.
- Logout tidak menghapus data cloud. Penghapusan seluruh data memerlukan konfirmasi dua kali.

## Ruang Pribadi (Vault) dan pemindahan media

- Unggahan dari album Foto/Video biasa tetap berupa file normal dan tidak dienkripsi Vault.
- Untuk unggah pribadi, buka Foto & Video → tahan menu → Pribadi, masukkan PIN/password/pola, lalu gunakan tombol **Tambah pribadi** di bagian Ruang Pribadi.
- Untuk memindahkan foto/video normal, tahan kartu media atau tumpukan hari dan pilih **Tambahkan ke enkripsi / jadikan pribadi**. Setelah pemindahan berhasil, file tidak tampil lagi pada album, tumpukan, pinned, arsip, atau sampah biasa.
- Album pribadi hanya dapat dibuat dari Ruang Pribadi. Saat seluruh album normal dienkripsi, media dan metadata nama/MIME dipindahkan dengan enkripsi AES-GCM.
- Pemilihan massal tersedia pada Catatan, Foto & Video, Arsip, dan Sampah. Arsip/Sampah menyediakan tindakan semua-item dengan dialog konfirmasi.

## Pemilihan massal

1. Tekan **Pilih** pada topbar di halaman Catatan, Foto & Video, Pinned, Arsip, atau Sampah.
2. Ketuk kartu untuk menandai atau membatalkan tanda. Tombol **Pilih semua** menandai semua item yang terlihat pada halaman tersebut.
3. Gunakan Arsipkan, Pindahkan ke sampah, Pulihkan, atau Hapus permanen. Tindakan selalu meminta konfirmasi sebelum dikirim.
4. Pada Arsip tersedia tombol ikon **Pulihkan semua**; pada Sampah tersedia tombol ikon **Hapus permanen**.


## Memilih dan mengelola banyak item

- Pada Catatan, tekan **Pilih** untuk menandai beberapa catatan, lalu pilih Arsipkan atau Pindahkan ke sampah.
- Pada Foto & Video, buka album atau tumpukan tanggal, tekan **Pilih**, lalu tandai media yang ingin dikelola. Di tampilan album, kamu juga dapat memilih album.
- Pada Arsip, gunakan Pilih untuk mengembalikan atau memindahkan item ke Sampah. Tombol **Kembalikan semua** menjalankan pemulihan seluruh arsip setelah konfirmasi.
- Pada Sampah, gunakan Pilih untuk mengembalikan atau menghapus item terpilih secara permanen. Tombol **Hapus semua permanen** mengosongkan seluruh Sampah setelah konfirmasi.
- Tekan **Pilih semua** untuk memilih semua item yang sedang terlihat pada halaman. Semua tindakan massal menampilkan konfirmasi sebelum diproses.

## Ruang Pribadi dan enkripsi

Upload dari album Foto/Video biasa tetap menjadi file biasa. Upload dari tombol **Tambah pribadi** di Ruang Pribadi langsung dienkripsi di browser. Untuk memindahkan media biasa, tahan kartu foto/video atau tumpukan tanggal lalu pilih **Tambahkan ke enkripsi / jadikan pribadi**. File akan dienkripsi dan dilepas dari album biasa; sesudah itu file hanya muncul setelah Ruang Pribadi dibuka.

Item terenkripsi tidak masuk ke Arsip/Sampah biasa dan tidak diproses oleh pembersihan otomatis 30 hari. Keluar dari Ruang Pribadi mengunci kembali kunci lokal dan membersihkan URL sementara serta metadata terdekripsi dari state tampilan.


## Keuangan dan Asisten AI (v1.7.0)

- Buka **Keuangan** dari sidebar. Dock bawah tidak berubah.
- Dompet, transaksi pemasukan/pengeluaran, transfer antar dompet, penyesuaian saldo, anggaran kategori, dan laporan bulan berjalan tersedia setelah migrasi keuangan dijalankan.
- Saldo dan transaksi disimpan melalui RPC database transaksional agar perubahan saldo dan catatan transaksi terjadi dalam satu transaksi database.
- Asisten AI berada di sidebar. AI menerima ringkasan yang relevan untuk pertanyaan keuangan/penyimpanan. Pencarian catatan yang diminta secara eksplisit dilakukan lokal di perangkat.
- Private Vault tidak pernah dimasukkan ke konteks AI. Jangan menulis kredensial ke prompt chatbot.


## Aura Cloud 1.8.0 — Keuangan dan AI

### Dashboard Keuangan

- Dashboard menampilkan saldo seluruh dompet, pemasukan/pengeluaran periode berjalan, arus kas bersih, dompet teratas, dan transaksi terbaru. Pada layar kecil, label statistik dipadatkan agar ikon dan nominal tetap mudah dibaca.
- Tombol Pemasukan dan Pengeluaran membuka form transaksi. Pilih kategori dari kartu ikon kategori, dompet, tanggal, dan nominal sebelum menyimpan.
- Tombol Dompet, Laporan, Pengaturan Keuangan, dan Kelola Transaksi membuka subhalaman tersendiri. Gunakan tombol Kembali untuk kembali ke halaman Keuangan sebelumnya.

### Riwayat dan laporan

- Riwayat Transaksi mendukung pencarian nama/kategori/catatan, filter jenis transaksi, dan kategori. Transaksi dapat dihapus satu per satu melalui aksi pada barisnya; penghapusan memakai RPC yang membalik efek saldo secara atomik jika riwayatnya masih dapat dibalik.
- Laporan mendukung periode Hari, Minggu, Bulan, Tahun, dan Kustom (tanggal mulai–akhir), ditambah filter kategori. Angka laporan dihitung dari transaksi yang berhasil dimuat dari Supabase.

### Pengaturan Keuangan

- Kelola kategori pemasukan/pengeluaran, nama, warna dan ikon. Kategori dapat memakai ikon bawaan atau ikon gambar pribadi yang diunggah ke bucket privat `finance-category-icons`.
- Budget Monitor ditempatkan di Pengaturan Keuangan, bukan dashboard. Atur batas mingguan/bulanan per kategori dan pantau status mendekati batas/overbudget.
- Target tabungan dan pengelolaan dompet juga tersedia pada halaman pengaturan/subhalaman terkait.

### Asisten AI

- Tombol Reset chat berada di luar area percakapan. Pesan bergulir di dalam jendela chat; kolom mengetik tetap di bagian bawah panel.
- Asisten menggunakan konteks yang relevan dengan pertanyaan, seperti saldo/dompet/transaksi/anggaran, metadata penyimpanan, metadata album, dan hasil pencarian catatan lokal. Jika suatu data tidak tersedia, AI harus menyatakannya dan tidak mengarang.
- Perintah seperti “buka laporan keuangan”, “tampilkan penyimpanan”, “buka album”, atau “buka arsip” dapat mengarahkan ke halaman terkait. Pencarian judul/isi catatan dilakukan di perangkat dan dapat membaca semua halaman catatan, tidak hanya halaman daftar 600 catatan pertama. Teks yang tampak seperti password, PIN, token, atau API key tidak dikirim sebagai isi catatan ke layanan AI.
- AI bukan pengganti pemeriksaan pengguna: AI tidak menghapus file, menyimpan transaksi, memindahkan saldo, atau mengubah anggaran sendiri.

### Smart Cleanup berbantuan AI

1. Buka Penyimpanan dan tekan **Analisa AI**. Aplikasi membaca seluruh halaman inventaris media, lampiran, dan metadata isi catatan melalui paginasi Supabase, menghitung ukuran catatan/lampiran, dan menilai metadata arsip/sampah. Isi foto/video dan isi Vault tidak dibaca.
2. Setelah hasil muncul, gunakan **Pilih** pada topbar untuk menandai kandidat yang ingin dipindahkan ke Sampah.
3. Tekan Pindahkan ke Sampah dan baca dialog konfirmasi. Tidak ada kandidat yang dipindahkan otomatis hanya karena AI merekomendasikannya.
4. Private Vault dikecualikan dari inventory dan rekomendasi cleanup.

### Pinned

Pinned menampilkan gabungan catatan serta media yang disematkan melalui filter jenis konten. Kotak pencarian teks tidak ditampilkan pada halaman Pinned karena isinya bukan hanya catatan.
