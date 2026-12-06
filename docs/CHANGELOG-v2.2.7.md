# Cloud-in v2.2.7 — Synchronized chart drill-down and clean navigation sessions

## Dashboard chart navigation
- The five-line overview is now drillable directly from the SVG trend lines/points and the legend rows.
- A single `v226SetChartMode` state transition updates the selected `Detail grafik` option, chart title/subtitle, selection label, legend and plotted series together.
- The same selection is keyboard-operable from focused SVG line groups and persists in the existing chart-mode preference.

## Workspace and browser navigation
- A new navigation epoch is established when a workspace is entered, explicitly logged out, or reset after more than ten minutes of inactivity.
- Recent refreshes still restore the last module as the workspace root; expired sessions and explicit logout start at Dashboard.
- Navigation snapshots created before logout/idle reset carry an old epoch and cannot restore an old module after the reset.
- Dashboard is stored as the root snapshot after idle expiry. The browser Back action may continue through older browser entries, but old Cloud-in route snapshots are ignored and cannot bring back the prior module.
- In-app Back continues to work for pages visited after the current workspace root is established.

## Compatibility
- No database migration or new environment variable is required.
- Asset URLs use `v=2.2.7`; Service Worker shell cache is `cloudin-shell-v35`.
