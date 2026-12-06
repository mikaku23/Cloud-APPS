# Cloud-in v2.2.6 — Idle-aware navigation and Dashboard intelligence

## Navigation lifecycle
- Ordinary refresh/reopen restores the last permitted page when the last recorded interaction is no more than 10 minutes old.
- After more than 10 minutes without interaction, the next return starts at Dashboard.
- Explicit logout always marks the next successful login to start at Dashboard.
- Activity timestamps are updated from pointer, keyboard, touch, click, input, wheel, and scroll interactions. A foreground/restore check also handles long-hidden tabs.

## Dashboard experience
- Replaces the former welcome hero with a futuristic Liquid Glass hero and a responsive analytics card.
- The overview has five grouped trend lines: Media (photo/video/encrypted), Notes, Storage + Backup, Archive + Trash, and Finance (income + expense).
- Group drill-down exposes the underlying lines: 3 media lines, 1 notes line, 2 storage/backup lines, 2 archive/trash lines, and 2 finance lines.
- Period filters are calendar-based in `Asia/Jakarta`: day (24 hourly buckets), week (Sunday–Saturday), month (calendar days), and year (12 months).
- Overview lines use a per-group normalized 0–100 trend index because counts, bytes, and Rupiah have different units. Detail charts show the actual counts, bytes, or currency values.
- Private Vault contributes only an item count and stored byte total; the chart never reads decrypted content or private names.

## Data integrity and offline behavior
- Chart data is built from owner-scoped Supabase rows and relevant activity metadata; optimistic local rows and pending offline queues are not chart inputs.
- A per-account local snapshot allows the last cloud-confirmed chart to remain visible offline. New offline items appear only after the corresponding sync completes and the chart fetches the updated cloud rows.
- Archive/trash status changes are recorded after successful online mutations and after successful outbox synchronization. Legacy rows without status events use their last update/create timestamp as a fallback.
- The Dashboard re-queries after note saves, module refreshes, completed sync, reconnect, and Delete All.
- Delete All removes app-owned chart records while preserving the cloud backup catalog and backup objects; the storage/backup chart is rebuilt from the remaining backup records.

## Compatibility
- No new SQL migration or environment variable is required. The release uses the existing `photos`, `notes`, `note_attachments`, `finance_transactions`, `cloudin_backups`, and `cloudin_activity_logs` tables when present.
- Bump app assets to `v=2.2.6` and Service Worker shell cache to `cloudin-shell-v34`.
- Encrypted-media trend uses the actual Vault transfer timestamp for media moved into Enkripsi after initial upload; new private uploads continue to use their creation timestamp.
