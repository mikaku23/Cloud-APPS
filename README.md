# Cloud-in v2.2.10

Cloud-in is a private personal cloud PWA with notes, photos/videos, encrypted Private Vault, storage tools, backup/restore, finance, offline sync, and Dashboard analytics.

## Upgrade v2.2.10

This release fixes slow/stalled Dashboard startup by showing the signed-in workspace before non-critical cloud hydration finishes. Data modules continue loading in the background with individual deadlines. Chart data sources are isolated, time-bounded, and report pending/partial/failure states accurately.

Replace repository files with this folder, push to GitHub, and redeploy on Vercel. See `docs/UPGRADE-v2.2.10.md` for post-deploy checks.
