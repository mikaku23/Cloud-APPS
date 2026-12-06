# Cloud-in v2.2.8 — Reliable dashboard trends and synchronized chart controls

## Dashboard analytics

- Chart points now show cumulative totals through each calendar bucket. Existing records from earlier dates remain visible as the baseline for the selected day, Sunday–Saturday week, month, or year.
- Detail metrics show the final cumulative value for the selected range rather than summing every plotted point.
- Dashboard chart data sources load independently with `Promise.allSettled`. A failure in one table no longer discards fresh rows successfully read from the other sources.
- When an individual source cannot be read, only chart series that depend on that source use the latest cached series. The dashboard reports failed sources and the successful row counts rather than silently presenting a stale all-or-nothing snapshot.
- The chart cache is namespaced to v2.2.8 and can read a previous v2.2.7 cache as a temporary fallback until the next successful cloud refresh.
- The default chart mode after a full page reload is always the five-line overview. Changing the Detail grafik selector, clicking an overview trend line, or choosing its legend all use the same in-memory chart mode setter.
- Trend lines have a larger invisible hit area to make drill-down easier on touch screens. Keyboard activation remains supported.
- Offline charts continue to use the last cloud snapshot; local pending edits are not included until Supabase confirms synchronization.

## Compatibility

- No SQL migration is required.
- No new environment variables are required.
- Existing v2.2.7 backups and data remain compatible.
