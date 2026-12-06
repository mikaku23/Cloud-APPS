# Upgrade ke Cloud-in v3.0.1

1. Unduh dan ekstrak ZIP.
2. Ganti seluruh isi repository dengan isi folder `aura-cloud` dari ZIP. Jangan hanya mengganti `app.js`; paket ini juga memperbarui Service Worker, konfigurasi versi aset, dan pemeriksaan startup.
3. Commit dan push ke branch deployment:

```bash
git add .
git commit -m "Fix Cloud-in startup and dashboard recovery"
git push
```

4. Tunggu deployment Vercel selesai.
5. Tutup PWA sepenuhnya, lalu buka kembali dari browser. Jika masih terlihat aset lama, buka domain melalui tab browser sekali agar Service Worker `cloudin-shell-v301` dapat aktif dan mengambil shell baru.

## Pemeriksaan setelah deploy

- Login saat online. Halaman yang dipulihkan harus tampil tanpa menunggu pembacaan seluruh tabel.
- Refresh Dashboard, Catatan, dan Galeri. Halaman harus dirender dari state lokal terlebih dahulu, sedangkan data cloud menyusul.
- Dengan DevTools Network, pastikan `app.js?v=3.0.1` berhasil dimuat. Permintaan `dashboard-chart-v300.js?v=3.0.1` boleh gagal tanpa menghalangi login atau navigasi; hanya panel grafik yang menampilkan peringatan. Service Worker juga menganggap modul ini opsional sehingga kegagalannya tidak membatalkan aktivasi cache aplikasi inti.
- Jika sumber Supabase lambat, data yang belum dimuat dapat tertunda, tetapi placeholder awal Dashboard tidak boleh menetap.

## Database dan environment

Tidak ada SQL migration atau environment variable baru pada v3.0.1. Pertahankan konfigurasi Supabase yang sudah digunakan oleh versi sebelumnya.
