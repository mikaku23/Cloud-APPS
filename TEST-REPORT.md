# Cloud-in v2.2.0 — Test Report

**Local smoke checks: 270/270 passed.**

Validated locally:
- JavaScript syntax for browser modules and Vercel API entry points.
- Unified single-root Dashboard rendering (prevents the old/new dashboard overlap).
- Manual Backup Center flow; no backup job is run automatically on every app startup.
- ZIP v3 manifest/root file, app/schema version, preferences, object hashes, Storage objects and pending local blobs.
- Resumable TUS cloud upload implementation and per-user backup catalog metadata.
- Same-auth-user, non-destructive restore merge, duplicate-media provenance, and missing-object reporting.
- IndexedDB outbox queues for the explicitly supported offline note, attachment, album, media, Vault-upload, and finance operations.
- Idempotent offline finance transaction RPC and media upload retry/hash verification.
- Global Search debounce, filters, selection overlays, close behavior, and stale-query invalidation.
- Help Center to AI handoff, application guide context, plain-text answer normalization, and storage metadata audit.
- Versioned PWA assets and `cloudin-shell-v29` cache.
- No credential-like API keys or local `.env` files are included in the package.

## Required owner-side validation

The test suite cannot authenticate to the owner's Supabase/Vercel projects. After deployment, run the additive SQL migration and verify Supabase RLS/Storage/TUS permissions, a real backup ZIP round trip, restore from a cleared content dataset while retaining the same Auth UID, multi-device offline queue reconciliation, OpenRouter behavior, and Vercel Cron. Background Sync when the browser is fully closed is not guaranteed.
