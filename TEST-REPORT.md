# Cloud-in v3.0.0 — Test Report

## Automated checks

- `npm run check:syntax` — passed for the main app, analytics module, config, and API functions.
- `npm run check` — passed **373 source/feature checks** plus the Dashboard v3.0 analytics test suite.
- Dashboard analytics suite — passed **57 assertions**, including real execution of `v300RenderSvgPlot()` against synthetic data. The renderer emitted five separate SVG series groups and preserved all five drill-down identities.
- Analytics fixtures cover media (photo/video/encrypted), notes, cloud/local backups, transactions, archive/trash/restore/permanent deletion, cloud-confirmed storage snapshots, weekly Sun–Sat buckets, hourly/yearly aggregation, and source-specific offline fallback.
- Delete All fixture confirms application activity resets while preserved backup records remain countable.
- ZIP integrity and a second test run after extraction are required release gates.

## Dashboard v3.0 metric rules

The main overview has exactly five event-count lines: Media, Notes, Backup, Archive/Trash, and Transactions. They share the same calendar buckets and one common logarithmic count mapping; the same raw count always maps to the same Y coordinate on every line. Summary cards, legends, and tooltips retain actual integer counts. The storage remaining percentage is separate and never mixed with item counts.

The SVG renderer draws zero/low-volume series before active/high-volume series, and uses separate dash patterns and marker shapes. Source row counts are surfaced in the Dashboard status so an empty range can be distinguished from a failed query.

## Test boundary

The analytics and renderer tests use synthetic fixtures, not the owner's live Supabase data. They verify source-level logic, query grouping, aggregation, and SVG generation, but do not prove that production RLS, live rows, Storage access, Vercel deployment settings, or a physical-device PWA are correct. Verify the live source counters after deployment; a legitimately empty category should remain at zero rather than receive fabricated values.
