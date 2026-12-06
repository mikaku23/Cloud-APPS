# Cloud-in v2.2.5 — Right-aligned, overflow-aware topbar

## Changes
- Correct the topbar flex layout so the left navigation/breadcrumb area remains on the left and the action viewport expands into all remaining card width.
- Keep the complete action rail pushed to the far right when all visible controls fit inside the viewport, preserving the established v2.2.3 alignment.
- When the action rail is wider than the available viewport, let the same intrinsic-width row overflow horizontally inside the glass card. Users can swipe, use a horizontal trackpad, convert a vertical mouse wheel gesture to horizontal movement, or focus the scroll region and use Arrow Left/Right or Home/End.
- Keep the scrollbar visually hidden and prevent the action buttons from wrapping or escaping the navbar card.
- Remove the mobile-only left-alignment override so the right-edge alignment rule applies consistently on desktop and mobile.
- Bump package and asset version to v2.2.5 and Service Worker shell cache to `cloudin-shell-v33` to prevent stale navbar CSS/JS from being reused.

## Preserved behavior
- Existing topbar action order, contextual visibility, icon styling, menu/back controls, and all v2.2.4 backup/restore/process behavior remain unchanged.
- No database migration or environment variable update is required.

## Validation
- Run `npm run check:syntax` and `npm run check`.
- Confirm the topbar actions sit against the right edge when there is enough room.
- Narrow the viewport until the action rail overflows, then swipe horizontally and verify every control remains reachable inside the glass card.
