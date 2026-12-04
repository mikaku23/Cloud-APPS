# Aura Cloud / Cloud-in v1.9.1 — Test Report

## Local verification

- `node --check assets/js/app.js`: passed.
- `node --check scripts/smoke-check.mjs`: passed.
- `npm run check`: 143 checks passed.
- PWA shell cache bumped to `cloudin-shell-v14`.
- JavaScript and CSS URLs use cache-busting version `1.9.1`.
- Application icon files validated as PNG; favicon is 192×192 RGBA with circular transparency.
- ZIP archive integrity is checked after packaging and after extraction.

## Regression coverage

- Dashboard is the default route; last page is restored after refresh.
- Legacy pages hide Dashboard when navigating away.
- Mobile dock provides Dashboard, Menu, Create, Pinned, and More.
- Finance and AI stay available in the sidebar and the Menu dock popover.
- Menu context actions support anchored open and animated close.
- AI storage results appear in a floating notification and expand into a glass card.
- Topbar Select remains accessible while the AI result card is expanded.
- Mobile AI chat composer fits above the dock on short viewports.
- Reduced-motion preferences disable heavy liquid transitions.
- Supabase and OpenRouter secrets are not included in browser source or this ZIP.

## Not covered by local tests

A real Supabase account, deployed Vercel environment, OpenRouter response, installed PWA on a physical device, and real uploads still require testing with the owner's own services and credentials.
