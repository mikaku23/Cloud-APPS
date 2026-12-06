# Upgrade Cloud-in v2.2.6

1. Replace the repository contents with this release.
2. Commit and push the changes to GitHub, then allow Vercel to deploy.
3. Reopen the installed PWA or refresh the website. The Service Worker shell cache is `cloudin-shell-v34`, and app CSS/JS assets use `v=2.2.6`.
4. Sign in and check that the Dashboard contains one new welcome hero and the analytics chart.
5. Test route memory: open Settings and refresh within 10 minutes (Settings should remain); close/leave the app for more than 10 minutes and return (Dashboard should open); explicit logout then login (Dashboard should open).
6. Test chart filters: Hari, Minggu, Bulan, Tahun. The week is the global Sunday–Saturday calendar week in Asia/Jakarta, not a rolling seven-day window.
7. Select each overview legend item or use the Detail grafik selector to inspect the individual series. The overview uses a normalized index; detail views show counts, bytes, or Rupiah.
8. Open the Dashboard online once to create the per-account cloud snapshot. Then test offline: chart values should remain at the last cloud-confirmed snapshot while new local edits wait in the queue. Reconnect and wait for sync to finish; the chart should refresh from Supabase.
9. Before testing Delete All, create a cloud backup. After Delete All, notes/media/finance/archive/trash trends should clear while the backup series remains visible if cloud backups still exist.

No SQL migration or environment variable update is required. The chart reads the existing tables and uses `cloudin_activity_logs` for precise new archive/trash transitions. For older rows without those events, the graph uses the row's last update/create time as a documented fallback.

Automated checks validate route-idle logic, calendar buckets, chart grouping, source isolation from pending offline queues, sync-triggered status logging, and asset cache versioning. Validate the deployed app against the owner's Supabase project and physical devices before relying on it as a live historical audit.
