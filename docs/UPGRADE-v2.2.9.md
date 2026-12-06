# Upgrade Cloud-in v2.2.9

1. Extract this ZIP and replace the repository contents with the included `aura-cloud` folder.
2. Commit and push the updated files to GitHub so Vercel can deploy the release.
3. Reopen the website or installed PWA. Asset URLs use `v=2.2.9`; the Service Worker shell cache is `cloudin-shell-v37`.
4. Sign in and confirm that the selected page appears immediately. Dashboard and chart data may continue loading in the background; unavailable sources are reported separately instead of holding the whole application on the startup screen.
5. Test Dashboard, Catatan, Foto/Video, Album, Vault, Penyimpanan, Keuangan, Backup, Arsip, and Sampah. Confirm that each becomes usable after its own data is available.

No database migration or environment-variable change is required for v2.2.9.

The automated test suite is local and does not authenticate against the owner's Supabase project or deploy to Vercel. Production verification still needs the deployed app and the owner's account.
