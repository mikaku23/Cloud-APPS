# Aura Cloud v1.9.3

## Performance and interaction improvements

- Reduced animation durations and blur compositing. New open/close transitions prioritize `transform` and `opacity`, with no animated blur filter.
- Preserved Liquid Glass appearance while lowering blur intensity on panels and floating cards.
- Added theme-aware Liquid Select popovers for native single-select controls, keeping the underlying form value synchronized.
- Restored the v1.8.3 hold-and-swipe navigation model across dock and sidebar.
- Drag navigation begins only from navigation items, not note/media cards.
- Dashboard, Menu, Create, Pinned, and More are valid dock swipe targets.
- Kept Finance Settings accessible from the application Settings page.
- Updated Service Worker cache to `cloudin-shell-v16` and cache-busting asset URLs to `?v=1.9.3`.

## Upgrade

Replace the project files in GitHub and redeploy Vercel. No Supabase SQL migration or Environment Variable changes are required for this version.
