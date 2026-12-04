# Aura Cloud / Cloud-in v1.9.5 — Test Report

## Local verification

- `node --check assets/js/app.js`: passed.
- `node --check scripts/smoke-check.mjs`: passed.
- `npm run check`: 162 checks passed.
- `npm run check:syntax`: passed.
- PWA shell cache bumped to `cloudin-shell-v18`.
- HTML, CSS, JavaScript and configuration use cache-busting version `1.9.5`.
- ZIP archive integrity will be checked after packaging and extraction.

## v1.9.5 changes

- Sidebar brand remains fixed while an internal flex scroll region contains the full navigation, Management section, Cloud Storage card and account controls.
- The sidebar scroll region uses `overflow-y:auto`, `touch-action:pan-y`, `overscroll-behavior-y:contain`, momentum scrolling and hidden scrollbars for WebKit/Firefox.
- AI storage notification displays a thin 10-second right-to-left progress indicator while unopened.
- Opening the notification cancels the countdown; it no longer expires while the result card is open.
- Closing the card or tapping outside animates the card back toward its top-right notification origin, then removes the notification.
- An unopened notification auto-dismisses after 10 seconds.
- Reduced-motion mode disables notification movement while preserving the notification lifecycle.

## Regression coverage

- Finance, AI, notes, gallery, Private Vault, storage, sidebar and dock routes remain in the source.
- AI cleanup selection remains independent of the card body and does not rebuild the card when checkboxes change.
- The topbar selection control remains excluded from outside-click dismissal while the result card is open.
- Secrets remain server-only and no API key is added to browser source.
- No database schema or Environment Variable changes are introduced.

## Not covered by local tests

A live Supabase account, deployed Vercel project, actual OpenRouter response, installed PWA on a physical phone, and direct touch behavior on device still require testing with the owner's environment.
