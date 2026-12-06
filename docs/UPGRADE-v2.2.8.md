# Upgrade Cloud-in v2.2.8

1. Extract the ZIP and replace the repository contents with the included `aura-cloud` directory.
2. Commit and push the updated files to GitHub.
3. Let Vercel deploy the new release.
4. Reopen the PWA or refresh the website. Static asset URLs use `v=2.2.8` and the Service Worker shell cache is `cloudin-shell-v36`.
5. Open Dashboard while online. Confirm the chart footer reports the row counts for Foto & video, Catatan, Lampiran, Backup cloud, Keuangan, and Riwayat status.
6. Confirm the initial chart mode is `Ringkasan · 5 garis`. Click each overview trend line and its legend; `Detail grafik` must move to the matching group. Change `Detail grafik` manually and confirm the graph and selection label change together.
7. Test Hari, Minggu, Bulan, and Tahun filters. Each point now represents the cumulative total through that bucket, so older records remain as the starting baseline.
8. Test offline mode after a successful online refresh. The app should show the last cloud snapshot and exclude pending local changes until sync completes.

No Supabase SQL migration or Vercel environment-variable changes are required. Live Supabase query permissions and production records must still be verified in the deployed account.
