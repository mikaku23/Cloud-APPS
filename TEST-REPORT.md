# Cloud-in v2.2.2 — Test Report

**Local smoke checks: 287/287 passed.**

This release restores the per-backup cloud `Pulihkan` action and enforces the requested action order: **Hapus (icon) → Unduh (icon) → Pulihkan**. Multi-select backup deletion remains available from the Backup Center `Pilih` control, with an in-panel count and a confirmed bulk-delete action.

Validated locally:
- JavaScript syntax for the client, configuration, and Vercel API entry points.
- Cloud backup row action order and required action attributes.
- Restore action routes to the existing owner-checked cloud restore flow.
- Individual and multi-select deletion controls remain present.
- Responsive action rail styles for desktop and mobile.
- Package version, cache version `cloudin-shell-v30`, and versioned asset URLs.
- ZIP integrity and a second smoke-test run after extraction.

Live restore against the owner's Supabase Storage/database and physical-device layout still require deployment validation.
