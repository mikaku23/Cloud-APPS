# Cloud-in v3.0.1

Cloud-in is a private personal cloud PWA with notes, photos/videos, encrypted Private Vault, storage tools, backup/restore, finance, offline sync, and Dashboard analytics.

## Release basis

This release is rebuilt directly on the complete Cloud-in v2.2.10 source tree (GitHub commit `4023f4720945d0d4fe6577f8301fb2beac3a8af0`). The original v2.2.10 Dashboard widgets and tools remain in place; the analytics hero/chart is added alongside them. Authentication, navigation, backup/restore, media, Vault, finance, offline sync, AI, and Liquid Glass UI behavior are retained. The v3.0.0 changes are limited to Dashboard analytics, the minimum activity-log hooks required for historical counts, release/cache versioning, and tests/docs.

## Dashboard analytics

The overview has five groups on one shared numeric/logarithmic scale and one identical calendar range: Media (photo/video/encryption events), Notes (created notes), Storage & Backup (remaining storage percentage as the line, with backup count shown alongside and split into a separate detail chart), Archive & Trash (entry/restore/permanent-delete events), and Finance (transaction row counts). The detail views split each group into its underlying series. The storage percentage and backup count are never added together. Weekly periods use Sunday–Saturday in Asia/Jakarta.

The chart reads cloud-confirmed Supabase rows and activity logs. Offline mode uses the last cloud snapshot; pending local changes do not change chart values until synced. Existing rows are counted using their creation timestamps when no v3 activity event exists. Historical actions that were permanently deleted before activity logging existed cannot be reconstructed.

## Upgrade

No new SQL migration or environment variable is required when the v2.2.10 migrations are already installed. Replace the repository contents with this release and deploy. See `docs/UPGRADE-v3.0.0.md` for the original v3.0.0 baseline procedure and `docs/UPGRADE-v3.0.1.md` for this patch.

## v3.0.1 date filter

Selecting the Hari period defaults to today in Asia/Jakarta. The calendar control remains available for selecting any other date, and manually chosen dates persist across refresh.
