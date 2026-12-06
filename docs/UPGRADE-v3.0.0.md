# Upgrade Cloud-in ke v3.0.0

1. Unduh dan ekstrak `aura-cloud-v3.0.0.zip`.
2. Ganti isi repository lokal dengan seluruh isi folder `aura-cloud` dari ZIP. Jangan menggabungkan sebagian file JavaScript/CSS saja; v3 menambahkan modul `assets/js/dashboard-chart-v300.js`.
3. Commit dan push ke branch deployment: `git add .`, `git commit -m "Release Cloud-in v3.0.0 analytics"`, lalu `git push`.
4. Tunggu deployment Vercel berhasil. Buka ulang PWA atau lakukan reload agar Service Worker `cloudin-shell-v300` aktif.
5. Buka Dashboard dalam keadaan online untuk mengambil snapshot cloud pertama v3.0.0. Pada pembukaan pertama, aplikasi memilih tahun yang mencakup paling banyak kelompok aktivitas. Setelah pengguna mengubah periode atau tanggal, pilihan itu disimpan per akun.
6. Periksa lima garis Ringkasan, total pada lima kartu, tooltip, dan menu Detail Grafik. Periksa pula kartu Sisa Penyimpanan yang terpisah dari hitungan item.
7. Uji mode offline setelah snapshot cloud berhasil dibuat. Perubahan lokal yang belum tersinkron memang tidak boleh mengubah chart offline.

## Database dan environment

Tidak diperlukan SQL migration maupun environment variable baru. v3.0.0 memakai `cloudin_activity_logs` yang telah ada. Pengguna yang belum menjalankan migrasi dasar v2.0 harus menyelesaikan migrasi tersebut terlebih dahulu karena tabel log aktivitas diperlukan untuk jejak pembuatan, status Arsip/Sampah, dan snapshot storage.

## Arti angka grafik

- Lima garis utama adalah jumlah event/record pada setiap bucket; bukan nilai Rupiah, byte, dan bukan total kumulatif.
- Sumbu visual jumlah menggunakan satu transformasi logaritmik bersama. Kartu, legenda, dan tooltip tetap menunjukkan nilai jumlah asli.
- Sisa storage merupakan persen kapasitas aplikasi yang dikonfigurasi, ditampilkan pada kartu/panel terpisah.
- Data lama yang tidak memiliki event log menggunakan record cloud yang masih tersedia sebagai fallback. Data yang telah dihapus permanen sebelum v3 dan tidak memiliki jejak lama tidak dapat direkonstruksi dari database.

## Pemeriksaan setelah deploy

- Pastikan permintaan `dashboard-chart-v300.js?v=3.0.0` berhasil dimuat.
- Pastikan status grafik menyatakan sumber mana yang berhasil/gagal dibaca.
- Jika hanya satu kategori memiliki aktivitas pada tahun yang dipilih, kategori lain boleh bernilai nol; cek total kartu dan pilih rentang/tahun lain untuk melihat riwayat sebelumnya.
- Jangan menghapus data produksi hanya untuk menguji grafik. Gunakan akun/data uji atau rentang tanggal yang aman.


**Catatan visual:** semua kategori memakai satu pemetaan skala logaritmik bersama (bukan normalisasi terpisah per garis). Kartu ringkasan dan tooltip tetap menunjukkan jumlah aktual. Status di bawah grafik juga menampilkan banyak baris yang dibaca untuk setiap sumber supaya kategori kosong dapat dibedakan dari query yang gagal.
