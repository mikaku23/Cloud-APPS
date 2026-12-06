# Cloud-in v2.2.6

Cloud-in is a personal cloud PWA built with HTML/CSS/JavaScript, Supabase, Vercel and OpenRouter.

## Upgrade v2.2.6
- Last-view restoration is preserved for refresh/reopen within 10 minutes; an idle period longer than 10 minutes and explicit logout return the next login to Dashboard.
- Dashboard now has a futuristic Liquid Glass hero and analytics chart with five grouped overview lines and interactive detail views.
- Calendar filters are Asia/Jakarta based. Weekly ranges follow Sunday–Saturday; month and year use calendar boundaries.
- Chart snapshots only include cloud-confirmed data. Offline edits stay out of the graph until sync succeeds; the last synced chart remains visible offline.
- Private Vault is counted without reading private content. Delete All clears app-data trends while preserving cloud-backup history and objects.
- No SQL migration or environment variable update is required.

## Deploy
Replace repository files with this folder, push to GitHub, and redeploy on Vercel. See `docs/UPGRADE-v2.2.6.md` for the route and dashboard verification steps.
