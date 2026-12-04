# Aura Cloud / Cloud-in v1.9.3 — Test Report

## Local verification

- `node --check assets/js/app.js`: passed.
- `node --check scripts/smoke-check.mjs`: passed.
- `npm run check`: 149 checks passed.
- PWA shell cache bumped to `cloudin-shell-v16`.
- JavaScript and CSS URLs use cache-busting version `1.9.3`.
- Application icon files validated as PNG; favicon is 192×192 RGBA with circular transparency.
- ZIP archive integrity is checked after packaging and after extraction.

## v1.9.3 regression coverage

- All regular HTML single-select controls are enhanced into a theme-aware Liquid Select popover; native select values and change events remain synchronized.
- Dynamically inserted selects are enhanced using a MutationObserver.
- Finance Settings shortcut remains available inside application Settings.
- Dock hold/drag uses the v1.8.3 navigation model, enhanced with a GPU-friendly liquid indicator.
- Only held navigation targets can initiate dock swipe; card long-press cannot hijack navigation when the pointer moves.
- The swipe targets include the Menu, Create and More dock controls.
- Motion uses short transform/opacity transitions and lower backdrop blur; animated blur filters are not used in the new transition keyframes.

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


## v1.9.3 checks
- Custom select enhancer: static and dynamically rendered select controls, native value preservation, bubbling input/change events, and themed popup list.
- Finance settings shortcut: available inside application settings and routes to Finance settings.
- Dock hold-and-drag: restores the v1.8.3 unified pointer model and adds a compositor-only liquid indicator for the five-item dock.
- Motion budget: reduced duration, compositor-only transform/opacity keyframes, no animated blur, reduced glass blur.
- PWA cache: cloudin-shell-v16.


## v1.9.3 checks
- Custom Liquid Select and dynamic select enhancement verified by static regression checks.
- Restored the v1.8.3 hold-and-swipe contract for dock/sidebar navigation and added a moving liquid dock indicator.
- Added a guard preventing note/media card long-press from starting navigation drag.
- PWA cache: `cloudin-shell-v16`.
