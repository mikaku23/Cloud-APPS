# Cloud-in v3.0.1 — Test Report

Build baseline: uploaded v2.2.10 archive and corresponding GitHub commit `4023f4720945d0d4fe6577f8301fb2beac3a8af0`. The existing v2.2.10 application tree was retained; the v3.0.0 patch changes only the chart engine/activity logging, chart styles, release/cache metadata, test scripts, and documentation. Supabase schema/migrations are unchanged.

Verification for the v3.0.0 baseline: 389 application smoke assertions and 25 analytics runtime assertions passed against the actual chart functions extracted from `assets/js/app.js`; JavaScript syntax checks passed for app, API, Service Worker, and test scripts. The analytics fixture covers five overview groups, each detail mode, Jakarta calendar buckets, event-per-period (non-cumulative) counts, storage snapshot step-forward, shared logarithmic scale with visibly distinct zero-value line styles/markers, cloud backup event/row deduplication and local export counts, transaction row counts independent of amounts, archive/trash lifecycle events, Hapus Semua behavior retaining backup count, legacy row fallback, and Private Vault metadata exclusion.

A schema-contract test caught and prevents the v2.2.10 photos query from requesting `photos.updated_at` (that column does not exist). The query now selects only fields present in the supplied v2.2.10 schema/migrations. The fresh offline chart snapshot also chooses the most-active year unless a manual range is stored. Successful cloud backup create/export/delete operations schedule a chart refresh so the backup series remains current. ZIP extraction and repeat test runs are required before release packaging.

The checks also verify distinct dash/marker styles for zero-value lines and historical cloud-backup counting after the live row is removed. The checks use local fixtures and the supplied SQL schema; they do not connect to the owner's live Supabase project. Live RLS, Storage, Vercel deployment, and physical PWA behavior must still be verified after deployment.


The v3.0.1 date-filter regression checks verify that selecting Hari anchors to the current Asia/Jakarta date, manual date selection remains possible and persists, invalid date values are rejected, and switching to week/month/year preserves the chosen anchor.


Final v3.0.1 verification: 390 application smoke assertions and 29 analytics runtime assertions passed. Added regression coverage confirms that choosing Hari jumps to the current Asia/Jakarta date, manually choosing a different date remains supported and persistent, invalid date input is rejected, and switching to Minggu/Bulan/Tahun preserves the selected anchor. The native date selector now has a visible calendar glyph and an accessible title/label.

The Asia/Jakarta boundary test explicitly verifies that a UTC timestamp on the previous calendar date becomes the correct current date for the daily filter.
