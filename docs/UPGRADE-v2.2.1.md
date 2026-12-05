# Upgrade Cloud-in v2.2.1

1. Use this package as the repository source and deploy with Vercel.
2. No new SQL migration is required; retain the existing v2.0 and v2.2 migrations.
3. No new Environment Variables are required.
4. Verify gallery album/day/detail previews for both photos and videos.
5. Test Backup Center download, delete-one and multi-select delete with a disposable archive first.
6. Test restore after default albums exist: album rows are mapped by ID or owner/name/media type to avoid uniqueness collisions.
7. Verify Delete All Data with a disposable account. It clears application data and app preferences but retains the Supabase login session, backup provenance and `cloudin_backups`/`cloud-backups` archive data.
8. Test Android Back from Settings → Finance Settings, Finance subpages, and Gallery album/day/detail levels.

## Data-safety constraints
- Backup restore is a non-destructive merge restricted to the same Supabase owner UID.
- Do not test Delete All Data on the only copy of valuable data; create and verify a cloud backup first.
- Processing dialogs remain locked until the operation reports success or failure.
