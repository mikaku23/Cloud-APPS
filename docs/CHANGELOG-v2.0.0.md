# Aura Cloud v2.0.0 — Personal Cloud Upgrade

## Data safety and recovery
- Backup & Restore Center: export ZIP lokal, backup cloud privat, daftar backup, merge restore, progress, serta pemulihan ciphertext Private Vault tanpa dekripsi.
- Backup mencakup Catatan, lampiran, album, foto/video, pengaturan Vault, data Keuangan, kategori dan ikon kustom, recurring rules, hutang/piutang, version history, aktivitas, perangkat, dan preferensi UI.
- Backup otomatis harian berjalan saat aplikasi terbuka dan online; tidak mengklaim berjalan ketika browser tertutup.
- Restore dibatasi ke akun pembuat backup untuk mempertahankan foreign-key identity; metadata file yang objeknya tidak ikut masuk ZIP dilewati.
- Note Version History menyimpan snapshot sebelumnya melalui trigger PostgreSQL saat isi/judul/status draf/tag diubah.

## Search and sync
- Smart Global Search untuk Catatan, foto/video, album, dan transaksi; konten Pinned dan Arsip tetap dapat dicari, Private Vault dikecualikan.
- Offline text-note cache dan IndexedDB queue, sinkronisasi saat online, serta dialog penyelesaian konflik lokal/cloud.
- Media, attachment, Vault, dan transaksi Keuangan tetap membutuhkan koneksi.

## Finance intelligence
- Transaksi berulang mingguan/bulanan/tahunan dengan persetujuan manual saat jatuh tempo dan constraint exactly-once per occurrence.
- Tanggal jangkar dipertahankan melewati bulan yang lebih pendek dan tahun kabisat.
- Hutang/piutang, pencatatan pembayaran atomik ke saldo dompet dan ledger transaksi, kalender, serta ekspor CSV/XLSX/PDF.
- Dana darurat sebagai tipe target tabungan.

## AI and storage intelligence
- Asisten AI mendapat konteks modul yang relevan: Catatan (pencarian lokal), Keuangan, Penyimpanan, dan navigasi aplikasi.
- Deteksi duplikat SHA-256 dilakukan di browser; hanya metadata hasil analisis yang dikirim ke LLM, bukan byte file. Kandidat duplikat dibatasi sampai 30 MB dan Private Vault dikecualikan.
- Rekomendasi AI tetap memerlukan tindakan/konfirmasi pengguna untuk operasi destruktif.

## Security and dashboard
- MFA TOTP melalui Supabase Auth, registry browser/perangkat, activity log, dan logout seluruh sesi.
- Dashboard widget yang dapat diatur.
- Existing RLS dan owner-scoped data dipertahankan; migrasi bersifat additive.

## Important operational boundaries
- Device registry bukan session revocation per perangkat; per-device revoke dan Passkey belum disertakan.
- Version History v2.0 berlaku untuk Catatan, belum untuk foto/video.
- Backup otomatis dijalankan ketika aplikasi dibuka, bukan background job saat browser tertutup.
- Offline sync v2.0 hanya mendukung teks Catatan.
- Uji integrasi nyata Supabase/OpenRouter/Vercel tetap diperlukan setelah deploy.

## Final hardening before v2.0 package
- Backup pagination uses `owner_id` for `private_vault_settings` because that table has no `id` column.
- Restore is restricted to the originating account to preserve row identities and foreign keys; missing objects are skipped with a completion warning rather than producing broken media rows.
- Daily backup timestamp is only recorded after a successful cloud upload.
- Monthly/yearly recurring schedules retain their original `anchor_day` across short months and leap years.
- OpenRouter context is compacted as valid JSON; if shortened, the payload is marked `contextLimited` so the model must not treat the context as exhaustive.
- Restoring preferences uses the full language application function, not only `document.documentElement.lang`.
