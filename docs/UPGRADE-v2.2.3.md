# Upgrade Cloud-in v2.2.3

1. Replace the current repository files with the contents of the `aura-cloud/` folder from this release.
2. Commit and push the changes to the connected GitHub branch.
3. Let Vercel deploy the new commit.
4. Reopen Cloud-in or refresh the installed PWA. The Service Worker cache has been advanced to `cloudin-shell-v31`.
5. Open Backup Center and check that every cloud backup row shows only the three icons in order: trash, download, restore.
6. Create a small test backup and verify its downloaded filename follows `backup-cloud-in-v2.2.3-YYYY-MM-DD_HH-mm-ss-object.zip`.
7. For a restore test, use a recent backup and check the restored media thumbnails in the Gallery. Keep the original backup until the restored files have been verified.

## Supabase changes

No new SQL migration is required. The existing `cloud-media`, `cloud-photos`, `photos.bucket_id`, and `cloudin_backups` structures are reused.

## Deployment validation boundary

Local syntax and smoke checks validate the app source and ZIP package. Actual Storage permissions, signed URLs, media restore, and PWA behavior still need a live check on the connected Supabase project and deployed Vercel app.
