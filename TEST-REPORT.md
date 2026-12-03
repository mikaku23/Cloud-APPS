# Cloud-in — Test Report

**Build:** Cloud-in 1.5.2 (Supabase API key compatibility patch)

## Checks included in the project

Run `npm run check` from the project root. The script verifies required files, JavaScript syntax, HTML mount points and unique static IDs, main navigation targets, PWA manifests/icons, media/image-video support, three-cover date stacks, JSZip download wiring, browser-side private-vault cryptography, mixed archive/trash stacks, RLS declarations, private Storage buckets, and the server-side 30-day cleanup route.

## Checks performed while assembling this revision

- `npm run check` completed successfully: **49 assertions passed**, including six JavaScript syntax checks.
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
