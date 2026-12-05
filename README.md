# Cloud-in v2.2.3

Cloud-in is a personal cloud PWA built with HTML/CSS/JavaScript, Supabase, Vercel and OpenRouter.

## Upgrade v2.2.3
- Backup Center row actions are icon-only and ordered: **Hapus → Unduh → Pulihkan**.
- Media bucket resolution is consistent for current `cloud-media` objects and legacy `cloud-photos` objects, including photo previews after restore.
- Photo restore can match a legacy manifest object by its unique object path when an old backup records a different bucket label.
- Individual photo signed URLs are retried when a batch signing response does not return a URL.
- Backup ZIP downloads use `backup-cloud-in-v[version]-[date]-object.zip` for both local exports and downloaded cloud backups.
- Existing Backup Center multi-select deletion and non-destructive restore remain available.
- No new Supabase migration or environment variable is required.

## Deploy
Replace repository files with this folder, push to GitHub, and redeploy on Vercel. See `docs/UPGRADE-v2.2.3.md`.
