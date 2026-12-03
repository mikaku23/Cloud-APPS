# Cloud-in — Test Report

**Build:** Cloud-in 1.6.1 (Topbar selection, hierarchical gallery back-navigation, and Vault transfer continuation)

## Checks included in the project

Run `npm run check` from the project root. The script verifies required files, JavaScript syntax, HTML mount points and unique static IDs, main navigation targets, PWA manifests/icons, media/image-video support, three-cover date stacks, JSZip download wiring, browser-side private-vault cryptography, mixed archive/trash stacks, RLS declarations, private Storage buckets, and the server-side 30-day cleanup route.

## Checks performed while assembling this revision

- `npm run check` completed successfully: **92 assertions passed**, including six JavaScript syntax checks.
- ZIP archive integrity was checked with Python `zipfile.testzip()` after packaging.

- JavaScript syntax checks were run for the app module, configuration module, Vercel API handlers, and service worker after edits.
- The source was reviewed for accidental inclusion of `SUPABASE_SECRET_KEY` and `CRON_SECRET` in browser assets.
- The PWA manifest references the Cloud-in 192 px and 512 px icon files.
- The deployment instructions separate browser publishable configuration from server-only Cron secrets.
- The Vercel cleanup endpoint sends modern `sb_secret_...` keys through the `apikey` header only (not as a Bearer JWT); legacy `service_role` JWT keys remain supported through the compatibility fallback.

## Not claimed as live-tested

This workspace does not have access to the owner's Supabase project, Admin credentials, Vercel project, or a physical Chrome installation target. Therefore the following still require deployment testing:

1. Supabase Auth login/session persistence and disabled public sign-up.
2. RLS and Storage policies against the actual project and existing records.
3. Real multi-file image/video upload, signed URL delivery, and ZIP download.
4. PIN/password/pattern setup, encryption/decryption, and recovery against a real browser session.
5. Daily Vercel Cron execution and permanent deletion after 30 days.
6. Installation and visual inspection on actual Android, iOS, tablet, and desktop devices.

The UI and source are prepared for these flows, but a successful local syntax check is not proof that production integrations have passed. Follow `docs/DEPLOYMENT.md` and `docs/USER-GUIDE.md` for the live acceptance test.


### v1.6.1 regression coverage

- A single unified opener handles pointer long-press and browser `contextmenu`, preventing native/JavaScript menu overlap; early browser events preserve drag navigation.
- Context menus are idempotent for the same anchor; only one delegated pointerdown controller exists.
- Vault uploads are explicit, encrypt file contents and sensitive file metadata, and use a dedicated Vault picker.
- Private rows store the Vault-entry date in queryable date columns; the original capture date remains encrypted in metadata.
- Normal media uploads remain unencrypted and public album/day queries filter `is_encrypted = false`.
- Moving media/day stacks into the Vault encrypts them, detaches them from ordinary albums, and removes the ordinary object after conversion; a failed source deletion attempts a database/storage rollback to avoid an orphan clear file.
- Archive/Trash views exclude encrypted media even while the Vault was previously unlocked.
- Bulk selection covers notes, individual media, day stacks, and albums; each destructive action confirms first.
- Restore-all and empty-trash operations process data in pages/batches and delete storage objects before database rows.
- Leaving the Vault revokes temporary object URLs and scrubs decrypted metadata from in-memory media rows.
- Service worker cache identifier was bumped to force clients to fetch this release.
- Client-side and Vercel Cron trash cleanup exclude encrypted Vault media.
- Private media/albums do not expose ordinary Archive/Trash actions.

The 92 checks are local static/syntax regression checks. They do not replace live testing against the owner's Supabase project or device testing.


### v1.6.1 UI and navigation regression coverage

- Select is positioned immediately before the Online connection indicator in the topbar.
- The shared Add (+) control is shown only for Notes/Drafts and Photo/Video (including the private gallery); Archive and Trash use icon-only restore-all/permanent-delete controls.
- Gallery empty states direct users to the topbar Add control instead of rendering duplicate upload buttons.
- Back navigation follows the hierarchy from photo detail to day stack, from day stack to its album or gallery root, and from an album to the normal library or Private Vault root.
- PIN/password/pattern authentication stores and resumes the exact pending single-media, day-stack, or album encryption operation.
- Successful Vault transfer marks the row encrypted, detaches ordinary items from public albums, and removes the clear Storage object; the prior release's rollback guard remains in place.
- Mobile note and media cards use compact icon/placeholder styles, and the PWA shell cache identifier is bumped to v5.

No SQL migration is required when upgrading from v1.6.0 to v1.6.1 because this release does not change the database schema.
