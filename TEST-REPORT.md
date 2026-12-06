# Cloud-in v2.2.4 — Test Report

Local checks run with `npm run check:syntax` and `npm run check`.

**Result: 315/315 smoke checks passed.** The runtime Storage simulation also verifies that a stale/denied media bucket falls back to the sibling bucket, the restored bytes match the expected SHA-256, and the object can produce a signed read URL.

Validated locally for this build:
- Backup Center action icons remain in one horizontal rail in delete → download → restore order.
- Topbar actions remain inside the glass card and scroll horizontally with an invisible scrollbar when crowded.
- Media backup probes both supported buckets and writes the bucket that actually returned the object into the manifest.
- Restore checks archive integrity, uploads or reuses the physical media object, downloads it again for SHA-256 verification, and verifies signed URL creation before saving metadata.
- Photo metadata upsert corrects an old path/bucket for a colliding photo ID and reads the stored metadata back for verification.
- Missing media objects are not inserted as broken photo records.
- Confirmation dialogs remain dismissible; only an active progress dialog blocks closing and browser Back.
- Operation-specific progress checklists cover backup, restore, upload, encryption, Delete All, trash cleanup, archive restoration, bulk actions, file download, and backup deletion.
- Versioned app assets and Service Worker cache identify v2.2.4 / `cloudin-shell-v32`.
- ZIP integrity and a fresh extraction are verified before delivery.

**Not covered by local tests:** live restore against the owner's Supabase Storage/database, Vercel deployment, and physical-device interaction/layout. These must be validated on the connected project after deployment.
