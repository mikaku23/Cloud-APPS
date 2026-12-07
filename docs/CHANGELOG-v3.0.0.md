# Cloud-in v3.0.0

## Baseline preservation
- Rebuilt directly from the complete v2.2.10 source archive / GitHub commit `4023f4720945d0d4fe6577f8301fb2beac3a8af0`.
- Preserves the original v2.2.10 Dashboard widgets/tools and adds the requested analytics hero/chart; navigation, session handling, Backup Center, restore verification, Photo/Video gallery, Private Vault, Notes, Finance, AI, offline queues, and Liquid Glass UI remain in place.
- No Supabase SQL migration or environment variable change.

## Dashboard analytics
- Five overview groups have distinct line patterns and point shapes (including zero-value lines), and share the same date buckets (Asia/Jakarta; weeks are Sunday–Saturday) and one common logarithmic numeric scale.
- Media combines photo, video, and Enkripsi events. Notes counts note records. Finance counts transaction records by transaction type, never currency amounts. Archive/Trash separately counts entry, restoration, and permanent deletion events.
- Storage is represented by remaining-capacity percentage; backup records/exports are shown as a count alongside the combined Storage & Backup group and separately in its detail view. Percentage and count are not added together.
- Detail views expose Media (3 lines), Notes (1), Storage/Backup (2 independent charts), Archive/Trash (5), and Finance (3).
- Chart events contain only IDs, event types, dates, and non-content metadata; private filenames and decrypted Vault contents are never read.
- Offline uses the last Supabase-confirmed chart snapshot. Pending offline changes are reflected only after successful sync.
- New `chart.created`, `chart.status`, `chart.permanent_delete`, and `chart.storage.snapshot` activity entries let the chart preserve future lifecycle history. Existing records without v3 logs use available row timestamps.
- Corrected the photos analytics query to avoid requesting the non-existent `photos.updated_at` column from the v2.2.10 schema.
- Cloud backup creation is recorded historically and deduplicated against the current backup row, so deleting a ZIP does not erase its creation event. Local ZIP exports count as separate backup events. Create/export/single-delete/bulk-delete actions refresh analytics after successful changes; a failed backup-table query does not discard fresh backup events from activity logs.
- Offline first-open applies the same most-active-year selection from the last cloud-confirmed snapshot; manual date selections remain authoritative.

## Validation
- 389 application smoke assertions and 25 chart runtime assertions pass.
- Syntax checks pass for application, API, Service Worker, and test scripts.
