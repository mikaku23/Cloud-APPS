# Cloud-in v2.2.6 — Test Report

**Result: 345/345 automated smoke checks passed** in the final source validation and fresh ZIP extraction validation. Commands: `npm run check:syntax` and `npm run check`.

The v2.2.6 checks cover:
- Idle-aware route restoration: refresh preserves the permitted previous route within 10 minutes; expired activity or explicit logout directs the next entry to Dashboard.
- Five grouped Dashboard trend lines and all requested drill-down line counts.
- Calendar period buckets in `Asia/Jakarta`, including Sunday–Saturday weeks.
- Mixed-unit overview normalization and actual count/byte/Rupiah units in detailed views.
- Vault analytics without reading private filenames or decrypted payloads, including the timestamp when an existing media item is moved into Enkripsi.
- Cloud-confirmed chart snapshots, offline snapshot display, and refresh after successful synchronization/reconnection.
- Backup retention after Delete All and the inherited v2.2.5 application smoke checks.

**Not covered by local tests:** live browser rendering on every device, physical touch behavior, live Supabase Auth/RLS/Storage access, actual data restore on the owner's Supabase project, and the deployed Vercel PWA. Those require validation in the deployed environment.
