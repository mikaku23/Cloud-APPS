# Upgrade Cloud-in v2.2.2

This is a frontend/action-layout correction over v2.2.1. No database migration is required.

1. Replace the GitHub repository contents with this `aura-cloud` folder.
2. Commit and push the update.
3. Redeploy the Vercel project.
4. Refresh the installed PWA so it fetches `cloudin-shell-v30`.

Backup cloud rows now show **Hapus → Unduh → Pulihkan**. The `Pilih` button remains in the Backup Center header and enables selecting multiple backups for deletion. Restoring a cloud backup continues to use the existing owner-checked restore flow.
