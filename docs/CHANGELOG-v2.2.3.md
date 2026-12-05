# Cloud-in v2.2.3 — Backup, media restore, and archive naming

- Changed each cloud backup row to three icon-only actions: **Hapus → Unduh → Pulihkan**. Accessible labels and tooltips remain on each icon.
- Standardized media bucket resolution. Explicit `bucket_id` is honored; legacy rows without it infer `cloud-media` from `/media/`, `/private/`, and restored-media paths, otherwise `cloud-photos` is used for legacy `/photos/` paths.
- Used the same resolver while creating backup ZIPs, restoring media objects, and generating gallery signed URLs.
- Added unique object-path fallback for older manifests whose bucket label differs from the resolved media bucket.
- Added individual signed-URL retry when a bulk signed-URL response has a per-object gap.
- Named exported and downloaded backup ZIPs as `backup-cloud-in-v[version]-[YYYY-MM-DD_HH-mm-ss]-object.zip`.
- Retained non-destructive merge restore, owner checks, duplicate detection, and multi-select backup deletion.
- Updated the app/package version to `2.2.3`, asset cache-busting URLs, and Service Worker shell cache `cloudin-shell-v31`.
- No SQL migration or environment-variable changes are required.
