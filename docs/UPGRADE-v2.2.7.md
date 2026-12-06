# Upgrade Cloud-in v2.2.7

1. Replace the repository contents with this `aura-cloud` folder.
2. Commit and push the changes to GitHub, then let Vercel deploy.
3. Reopen the PWA or refresh the website. The Service Worker cache is `cloudin-shell-v35` and app assets use `v=2.2.7`.
4. Verify: refresh while on Settings and confirm Settings remains the root page; log out and log in again and confirm Dashboard is the root; use browser Back and confirm the pre-logout module does not return; wait over ten minutes in a backgrounded app and return to confirm Dashboard is shown.
5. On Dashboard, click each coloured line/legend in the five-line trend chart and confirm the `Detail grafik` selector, title, selected label, legend and plotted lines all change together. Also verify changing the selector updates the chart.

No SQL migration or new environment variable is required. Live browser history and Supabase authentication behavior should still be verified on the deployed PWA/device.
