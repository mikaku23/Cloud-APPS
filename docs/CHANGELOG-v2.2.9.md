# Cloud-in v2.2.9 — Dashboard-first startup and bounded cloud hydration

## Startup reliability

- The workspace shell and the selected route render immediately after a valid Supabase session is available. Startup no longer waits for all metadata, media, album, Vault, storage-statistics, and Trash-maintenance requests before showing the app.
- Workspace data hydration runs independently in the background with per-task deadlines and isolated error reporting. A slow or unavailable module no longer blocks Dashboard rendering or prevents other modules from loading.
- Default album creation is followed by a bounded album refresh so first-use default albums are visible even if the initial album list raced the creation request.
- Notes, media, albums, Vault settings, gallery day groups, storage statistics, offline note cache/sync, device registration, pending media, and Trash maintenance remain part of the initialization flow.
- Once background hydration completes, Dashboard content refreshes without resetting the active route or navigation history.

## Chart reliability

- Chart reads now have a per-source deadline. A stalled table request is aborted where the Supabase query builder supports `abortSignal`, then handled as a source-level failure so the chart can render with fresh successful sources and a prior snapshot only for affected series.
- Paginated cloud reads accept an optional AbortSignal and stop paging when the request is cancelled.
- Concurrent Dashboard/chart refresh triggers are coalesced into one active fetch plus at most one follow-up refresh.
- The last known cloud chart snapshot is rendered immediately while online refresh is in progress. Pending local outbox records remain excluded.
- Chart cache namespace advances to v2.2.9 while retaining read compatibility with v2.2.8 and v2.2.6 snapshots.

## Compatibility

- No SQL migration is required.
- No new environment variables are required.
- Existing v2.2.8 backups and application data remain compatible.
