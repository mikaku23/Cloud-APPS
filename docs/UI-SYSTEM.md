# Cloud-in — Sistem Antarmuka

## Brand direction

- Brand: **Cloud-in** — a personal cloud with a soft, liquid-glass identity.
- Mark: an abstract water/glass loop built as SVG so it remains crisp as a favicon, app icon, or brand mark.
- Typography: DM Sans with system fallbacks.
- Light theme: pale blue-grey glass surfaces, deep blue text, cyan/blue/violet accents.
- Dark theme: deep navy surfaces, soft white text, brighter cyan/blue/violet accents.

The core palette intentionally carries forward the MINI POS Project Control website's light background (`#eef5f8`), dark background (`#081321`), cyan, blue, and violet accent family.

## Liquid interaction mapping

Based on `liquid konsep.pdf`:

- Pages 1 and 9: buttons and cards respond to press with a glossy highlight, scale compression, and spring return.
- Pages 1 and 10: navigation items support press/hold and drag across destinations; the navigation itself remains fixed in order.
- Pages 3 and 6: navigation surfaces use a translucent dock/pill surface and a compact active state.
- Page 8: selection controls use a rounded glass capsule that transitions between cancel and confirm actions.
- Page 5: text surfaces receive tactile feedback while the editor keeps standard text selection and editing behavior.

The app avoids applying expensive blur filters to every animated frame. Most motion is transform/opacity-based; backdrop blur is reserved for static glass surfaces and modal layers.

## Gallery mapping

Based on `galery konsep.pdf`:

- Page 1: the gallery overview groups photos into date cards. A date cover shows up to three latest photos in a layered stack, with the date and exact photo count below.
- Page 2: opening a date reveals the full photo grid for that day.
- The download action starts selection mode. In the overview, users select days; inside a day, users select individual photos. A bottom glass capsule shows the selection count, cancel action, and confirm action.
- Confirmation states the total number of photos and the exact selected dates before the ZIP download begins.

## Responsive layout

- Desktop: fixed glass sidebar, topbar, and content canvas; notes use a three-column grid and albums use a four-column date grid.
- Tablet: narrower sidebar/dock behavior and reduced grid columns.
- Mobile: compact topbar, two-column note/date cards, three-column photo grid, and a floating bottom navigation dock above the device safe area.
- Small phones: notes reduce to one column and photos to two columns to preserve usable touch targets.
- Reduced-motion preference disables nonessential transitions.
