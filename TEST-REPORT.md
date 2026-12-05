# Cloud-in v2.2.3 — Test Report


**Local smoke checks: 293/293 passed.**

Validated locally:
- JavaScript syntax for the client, configuration, and Vercel API entry points.
- Backup Center row action order and icon-only Pulihkan control, including accessible label and title.
- Existing individual and multi-select backup deletion actions.
- Restore route, owner guard, non-destructive merge, duplicate provenance, and old-manifest path fallback.
- Consistent media bucket resolver for current and legacy photo object paths, including stale bucket-label correction.
- Backup creation, restore, and gallery signed-URL code use the same bucket resolution logic.
- Per-photo signed URL retry after an incomplete batch response.
- Local and cloud-download ZIP filename convention.
- Versioned app assets and Service Worker cache `cloudin-shell-v31`.
- ZIP integrity and a second smoke-test run after extraction.

Live restore against the owner's Supabase Storage/database, Vercel deployment, and physical-device layout still require validation on the connected project.
