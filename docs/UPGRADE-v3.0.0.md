# Upgrade to Cloud-in v3.0.0

## GitHub: restore the v2.2.10 tree, then overlay v3.0.0

This release is based on the uploaded v2.2.10 archive and GitHub source commit `4023f4720945d0d4fe6577f8301fb2beac3a8af0`. The following procedure creates a normal restore commit and then a normal v3.0.0 release commit. It does not rewrite Git history or require a force push.

Before starting, commit or back up any unrelated local changes. In the repository:

```bash
git fetch origin
git switch main
git pull --ff-only origin main
git status --short
```

Make sure the working tree is clean. Then restore the tracked files to the v2.2.10 commit tree and record that baseline:

```bash
git restore --source=4023f4720945d0d4fe6577f8301fb2beac3a8af0 --staged --worktree .
git add -A
git commit -m "Restore Cloud-in v2.2.10 baseline"
git push origin main
```

Next, extract `aura-cloud-v3.0.0-from-v2.2.10.zip` and copy the **contents** of its `aura-cloud/` folder into the repository root. Do not create a nested `aura-cloud/aura-cloud` folder. Then commit and push v3.0.0:

```bash
git add -A
git commit -m "Release Cloud-in v3.0.0 dashboard analytics"
git push origin main
```

Vercel will deploy the new `main` commit. If `git restore` reports conflicts or the repository contains work that must be kept, stop and back up/reconcile that work rather than force-pushing.

## Supabase and deployment

- No new SQL migration is required when the v2.2.10 Supabase migrations (including `20261205_cloudin_v20.sql`, which creates `cloudin_activity_logs` and `cloudin_backups`) are already applied.
- No new environment variables are required.
- Deploy the v3.0.0 commit to Vercel and allow the new `cloudin-shell-v300` Service Worker to install.
- Open Dashboard online once so it can save the first cloud-confirmed analytics snapshot and the first storage-percentage snapshot. Cloud backup creation is recorded in activity history and deduplicated against its current database row; local ZIP exports are recorded as separate backup events.

## Verification after deployment

1. Confirm the original v2.2.10 Dashboard widgets and tools, plus all other pages and controls, remain available.
2. Open Dashboard; its default chart view shows five summary groups.
3. Inspect source diagnostics below the chart. A failed source is reported separately; it must not be mistaken for a real zero.
4. Select Media, Notes, Storage/Backup, Archive/Trash, and Finance. The Detail selector and clicked overview group should always remain synchronized.
5. Check week boundaries: Sunday–Saturday, Jakarta time.
6. Add one item, transaction, or backup; perform an archive/trash/restore action; and confirm the chart changes after cloud sync.
7. Delete one cloud backup and check that the historical creation count remains while the current Backup Center list reflects the deletion.
8. Test offline: values remain at the last cloud-confirmed snapshot until sync completes.

The chart can reconstruct current legacy rows from their timestamps, but actions permanently deleted before v3.0 activity logging existed cannot be reconstructed.
