# Upgrade Cloud-in v2.2.4

1. Replace the repository contents with this release.
2. Commit and push the changes to GitHub; allow Vercel to deploy.
3. Reopen Cloud-in or refresh the installed PWA. The Service Worker shell cache is now `cloudin-shell-v32`.
4. Create a **new** backup after deployment. Verify the summary reports `0` missing objects before relying on it.
5. Test restore with a small backup first. After restore, check that the photo thumbnails load and that opening a photo displays the full-size image—not only its filename or placeholder.
6. Only after that test passes, rely on the new backup for a larger restore.

No SQL migration or environment variable update is required. Backups created before v2.2.4 that already marked media objects as missing do not contain the original bytes and cannot recreate those files.

The automated local checks do not replace a live test against the project's Supabase Storage/database and the deployed PWA.
