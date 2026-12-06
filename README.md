# Cloud-in v2.2.4

Cloud-in is a personal cloud PWA built with HTML/CSS/JavaScript, Supabase, Vercel and OpenRouter.

## Upgrade v2.2.4
- Backup Center row actions are icon-only and stay horizontal: **Hapus → Unduh → Pulihkan**.
- Crowded topbar controls can be scrolled sideways within the navbar glass card; the scrollbar is hidden.
- Media backup and restore resolve between `cloud-media` and `cloud-photos`, preserve the actual bucket in the manifest, and verify the restored object bytes before restoring photo metadata.
- Restored photo metadata is read back and checked against the exact Storage path and bucket, preventing a stale filename-only record from being treated as a successful restore.
- Confirmation dialogs remain dismissible; active process dialogs are locked and display operation-specific checklists.
- Backup ZIP downloads use `backup-cloud-in-v[version]-[date]-object.zip` for local exports and cloud backup downloads.
- Existing Backup Center multi-select deletion and non-destructive restore remain available.
- No new Supabase migration or environment variable is required.

## Deploy
Replace repository files with this folder, push to GitHub, and redeploy on Vercel. See `docs/UPGRADE-v2.2.4.md` for the post-deploy restore test.
