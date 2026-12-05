# Upgrade Cloud-in v2.0.0 → v2.2.0

## Supabase
Run `supabase/migrations/20261206_cloudin_v22.sql` in the existing project after the v2.0.0 migration. This is additive: it adds media duplicate/restore metadata, backup catalogue metadata, an offline finance idempotency key, and an idempotent finance RPC. It does not drop tables or delete user data.

The private `cloud-backups` Storage bucket and owner-only policies are created by `20261205_cloudin_v20.sql`; do not create another bucket.

## Vercel and secrets
Keep existing Environment Variables. `OPENROUTER_API_KEY` stays server-side only. No additional variable is needed.

## Deploy
Replace repository contents with this `aura-cloud` folder, push to GitHub and deploy on Vercel. Service Worker cache is `cloudin-shell-v29`.

## Backup and Restore
Backup is manual from Backup Center. ZIP v3 contains `backup.json`, `preferences.json`, `objects-manifest.json`, RLS-readable metadata, referenced Storage objects, object SHA-256 hashes and pending local outbox blobs. It records source app/schema version. Private Vault files remain AES-GCM ciphertext; plaintext PIN/password is never exported.

Cloud upload uses resumable TUS in the private per-user bucket. Restore is limited to the same Supabase Auth user. It uses a non-destructive merge; existing data is kept. Missing media/records are restored. Byte-identical media are copied as separate entries and marked `restored_duplicate`. Missing source objects are reported. This is not recovery for a deleted Auth user or deleted Supabase project.

## Offline scope
IndexedDB outbox supports cached text note edits, new attachments, new photo/video uploads (up to 100 MB each), new Vault uploads while unlocked, album create/rename/state, cached media archive/trash/restore and ordinary income/expense transactions with idempotency IDs. Finance cache must first be populated online.

The browser synchronizes when it is online and Cloud-in is open. Background Sync after the browser is closed is not guaranteed. Permanent deletion, conversion of existing remote files into Vault, finance transfers/adjustments, wallet/category creation, full cloud search and other operations requiring fresh cloud state remain online-only. Clearing browser storage before pending items sync can lose local-only data; keep the app open until the queue is zero and maintain backups.

Run `npm run check:syntax` and `npm run check`. Live Supabase/OpenRouter/Vercel and device checks require the owner's deployed environment.
