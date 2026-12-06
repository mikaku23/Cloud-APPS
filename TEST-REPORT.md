# Cloud-in v2.2.7 — Test Report

**Result: 359/359 automated smoke checks passed** in the final source validation and fresh ZIP extraction validation. Commands: `npm run check:syntax` and `npm run check`.

The v2.2.7 checks cover:
- Idle-aware route restoration: refresh preserves the permitted previous route within 10 minutes; expired activity or explicit logout directs the next entry to Dashboard. A new navigation epoch prevents Back/Forward from restoring routes from an earlier login session, and logged-out history events cannot reopen workspace views.
- Five grouped Dashboard trend lines and all requested drill-down line counts. Clicking an overview line or legend synchronizes the Detail grafik selector, chart title, selection label, and rendered detail series.
- Calendar period buckets in `Asia/Jakarta`, including Sunday–Saturday weeks.
- Mixed-unit overview normalization and actual count/byte/Rupiah units in detailed views.
- Vault analytics without reading private filenames or decrypted payloads, including the timestamp when an existing media item is moved into Enkripsi.
- Cloud-confirmed chart snapshots, offline snapshot display, and refresh after successful synchronization/reconnection.
- Backup retention after Delete All and the inherited v2.2.5 application smoke checks.

**Not covered by local tests:** live browser rendering on every device, physical touch behavior, live Supabase Auth/RLS/Storage access, actual data restore on the owner's Supabase project, and the deployed Vercel PWA. Those require validation in the deployed environment.


## v2.2.7 regression additions
- Session navigation roots use an epoch to prevent pre-logout/pre-idle route snapshots from being restored.
- Chart drill-down from SVG line groups and legend rows uses the same mode setter as the Detail grafik select.
- Refresh within the idle window keeps the last module as the new root; logout and expired sessions establish Dashboard as the new root.
