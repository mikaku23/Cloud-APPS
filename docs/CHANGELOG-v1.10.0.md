# Cloud-in v1.10.0 — Transparent splash icon

- Replaced the square-backed launch splash image with a standalone transparent liquid-cloud symbol.
- Added transparent `any` PWA icons at 192px and 512px.
- Rebuilt `maskable` variants with the cloud symbol centered inside the adaptive-icon safe area and transparent outside, removing the full square tile.
- Updated favicon and Apple touch icon to the transparent symbol.
- Removed the splash tile border/background and changed its image rendering to `contain` with a subtle drop shadow.
- Bumped Service Worker cache to `cloudin-shell-v23` and CSS/JS URLs to `1.10.0`.
- No database migration or Environment Variable changes required.

After deployment, remove the previously installed PWA and install it again so Android refreshes the launcher icon and generated launch screen.
