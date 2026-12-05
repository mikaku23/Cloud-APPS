# Cloud-in v2.2.0

- Unified the Dashboard renderer and removed old/new duplication.
- Added Backup & Restore to the More dock menu and sidebar; startup backup is disabled.
- Backup ZIP v3 contains the root `backup.json`, source app/schema version, preferences, SHA-256 object manifest, RLS-readable table data, referenced Storage objects, and pending offline blobs.
- Fixed cloud backup catalogue insertion to use the actual `cloudin_backups.id` primary key; resumable TUS remains enabled.
- Restore is same-owner, non-destructive merge and marks copied duplicate media with deterministic restore provenance.
- Offline outbox covers note edits/attachments, album create/update/state, new photo/video/Vault uploads, cached media state changes, and idempotent ordinary income/expense transactions.
- Rehydrates offline-created albums after reload and preserves album association for queued media uploads.
- Global Search remains topbar-permanent, uses 320 ms debounce, filters, selection and suction-close; stale in-flight search responses are invalidated on each keystroke.
- Help Center search/AI handoff and accurate settings order are included.
- AI guide and metadata-only storage audit document their true limits.

Run `supabase/migrations/20261206_cloudin_v22.sql` after the v2.0.0 migration. No new Environment Variables.
