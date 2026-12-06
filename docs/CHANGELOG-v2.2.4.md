# Cloud-in v2.2.4 — Restore media, responsive topbar, and process dialogs

## Changes
- Fix Backup Center action rail so the three icon-only actions stay on one horizontal line in delete → download → restore order at mobile and desktop widths.
- Keep all topbar actions inside the glass card. When they do not fit, the action rail scrolls horizontally by touch, trackpad, keyboard focus, or mouse wheel; its scrollbar is hidden.
- Resolve the actual media Storage bucket during backup. Probe both supported buckets when metadata labels are stale and save the bucket that actually returned the object into the archive manifest.
- Restore media using the manifest bucket with a fallback to the sibling media bucket. Verify the restored Storage object by downloading it again and comparing SHA-256; also verify that a signed read URL can be created before writing photo metadata.
- Upsert restored photo metadata so an existing ID cannot silently keep an outdated object path or bucket. Read the metadata back and verify its exact path and bucket before declaring the photo restored.
- Do not insert a broken gallery row when the ZIP does not contain the corresponding object. Report missing objects instead.
- Keep confirmation dialogs dismissible with X, Cancel, backdrop tap, and Escape. Only an active progress dialog is locked; it unlocks after success or failure.
- Show operation-specific progress checklists for backup, restore, upload, encryption, Delete All, trash cleanup, archive restoration, bulk actions, file downloads, and backup deletion. Completed stages receive a check mark; the current stage is animated; failed stages are marked.
- Use a stable filename for local backup exports and cloud backup downloads: `backup-cloud-in-v[version]-[date]-object.zip`.
- Bump package/assets to v2.2.4 and Service Worker shell cache to `cloudin-shell-v32`.

## Database
No SQL migration or environment variable change is required for this release.

## Restore note
Backups created before v2.2.4 that already marked a media object as missing do not contain its original bytes. Such an object cannot be reconstructed from that ZIP; create a new backup after deployment and ensure its missing-object count is zero.
