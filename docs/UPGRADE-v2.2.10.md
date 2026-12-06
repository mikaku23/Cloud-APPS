# Upgrade Cloud-in ke v2.2.10

1. Ekstrak ZIP dan ganti isi repository dengan folder `aura-cloud`.
2. Jalankan `npm run check:syntax` dan `npm run check`.
3. Commit dan push ke Vercel.
4. Setelah deploy, tutup lalu buka ulang PWA agar Service Worker `cloudin-shell-v38` digunakan.

Tidak perlu menjalankan SQL migration atau menambahkan environment variable.
