# Cloud-in — Test Report

**Build:** Cloud-in 1.5.1 (hybrid-storage revision)

## Checks included

Run `npm run check` from the project root. It verifies required files, JavaScript syntax, HTML mount points and unique static IDs, main navigation targets, PWA manifests/icons, media image/video support, date-stack covers, JSZip download wiring, browser-side Private Vault cryptography, mixed archive/trash stacks, RLS declarations, private Supabase Storage buckets, the server-side 30-day cleanup route, hybrid migration structure, Google token encryption, OAuth state signatures, Tigris presigned URL construction, and separation of public/server-only configuration.

Run `npm run check:syntax` to parse every JavaScript and MJS file in `api/`, `assets/js/`, `scripts/`, and the service worker.

## Checks performed in this revision

- `npm run check` completed successfully: **47 Cloud-in assertions** and **18 hybrid-storage assertions** passed.
- `npm run check:syntax` completed successfully: **26 JavaScript/MJS files** parsed without syntax errors.
- Google refresh-token encryption/decryption round-trip passed using test-only random values.
- OAuth state signing and tamper rejection passed using test-only values.
- Tigris presigned URL host, expiry, signature shape, and unsupported-method rejection passed with test-only credentials.
- Hybrid SQL migration static checks passed; the migration is additive and does not drop/truncate existing media data.
- Static checks confirmed server-only credentials are not present in browser source files.
- Archive integrity and secret-file exclusion are checked again when the final ZIP is created.

## Not claimed as live-tested

This workspace does not have access to the owner's live Supabase project, Google account/OAuth approval, Tigris credentials, Vercel deployment, or a real browser session. Therefore no claim is made that the following production flows have already passed:

1. Supabase SQL migration on the owner's production database and actual RLS behavior.
2. Google OAuth consent, refresh-token exchange, Google Picker, Drive resumable upload, or Google Photos Picker.
3. Tigris CORS preflight, live presigned upload, object read, playback, or delete.
4. Vercel environment-variable resolution, deployed serverless functions, or Production deployment.
5. Existing-data regression testing against the owner's private notes, albums, media, and Private Vault content.
6. Vercel Cron execution and provider-specific cleanup under real object data.

Local tests are not end-to-end cloud tests. Follow `docs/HYBRID-STORAGE.md` and complete its live acceptance checklist using non-important test files before enabling Tigris for production use.
