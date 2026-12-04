# Aura Cloud v1.9.4 — Interaction and Smart Cleanup polish

## UI and interaction
- Press/hold preserves each control's computed border radius instead of changing it into a square or unrelated radius.
- Sidebar now scrolls as one continuous column when content does not fit; scrollbar indicators are visually hidden while scrolling remains enabled. Added spacing and a subtle divider before Cloud Storage.
- Motion was tuned to be perceptible but brief: small transform/opacity spring transitions, no animated blur. Reduced-motion preferences remain respected.

## Notifications
- Toast notifications are capped at 10 seconds and use a short exit transition.
- Smart Cleanup analysis notification expires 10 seconds after results are ready, whether or not it is opened. Closing the expanded card or clicking outside it dismisses the notification entirely.

## AI cleanup selection
- Selection action bar is now a separate raised glass surface immediately below the expanded analysis card; it no longer overlays report content.
- Selecting/deselecting candidates updates checkboxes, count, and action button in place without reconstructing the analysis card, preserving its scroll position.
- Topbar Select expands the result card if needed and remains usable without closing the card.

## Cache
- Static asset URLs use `?v=1.9.4`; PWA shell cache is `cloudin-shell-v17`.

## Database
- No SQL migration required.
