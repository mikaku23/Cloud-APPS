# Cloud-in v3.0.2 — Test Report

## Automated checks

- `npm run check:syntax` — passed for application code, analytics module, configuration, and API functions.
- `npm run check` — passed **373 feature/source checks**, **57 analytics assertions**, and **53 startup assertions** (483 total assertions/checks).
- Analytics suite executes the actual SVG renderer with synthetic data and verifies the five series and drill-down identities.
- Startup suite executes the real startup helpers with delayed mock configuration, delayed Supabase SDK delivery, and delayed `getSession()`; it verifies that `boot()` returns immediately, login remains enabled, configuration/SDK requests overlap, and session restoration remains detached.
- Startup suite checks that the initial HTML contains no full-screen splash node and no modulepreload of the full application bundle.
- Service Worker install handler is executed in a VM and verifies that only core app assets are precached.
- Helper deadline is separately tested with both resolved and permanently pending promises.
- The supplied v2.2.7, v2.2.8, v2.2.10, and v3.0.0 ZIPs were compared around startup, authentication, workspace hydration, analytics module loading, and Service Worker cache behavior.
- The final ZIP must pass integrity verification and a second test run after extraction.

## Findings from version comparison

- v2.2.7 was the user's last reported normal baseline.
- v2.2.8 introduced startup work that could be held by sequential awaited cloud reads before the workspace route appeared.
- v2.2.10 detached parts of workspace hydration but still retained nested legacy startup/route wrappers.
- v3.0.0 added a static chart-module dependency at the start of `app.js`; if that module failed to load, the complete app module could fail before boot/auth/navigation started.
- v3.0.1 made the chart module optional but still left the login controls disabled while configuration and the Supabase SDK loaded; boot awaited those requests and persisted-session lookup before returning. This made the entry page feel blocked on slower networks even after the visual splash was dismissed.

## v3.0.2 changes under test

- Removed the blocking splash node from initial HTML.
- Removed full-app modulepreload and made Google Fonts non-blocking.
- Enabled login and forgot-password controls from initial HTML.
- Made auth setup lazy/shared: it starts in the background, and an explicit login action can await the same promise if setup is still pending. The chart module is deferred until Dashboard is opened, and the assistant robot image is low-priority/lazy.
- Made `boot()` return without awaiting config, SDK import, or session restoration.
- Kept session restoration subscribed and bounded in the background.
- Preserved the v3 dashboard, five-line event-count overview, analytics fallback, route recovery, and detached workspace hydration.
- Kept Service Worker install limited to a compact core shell; robot/analytics assets are fetched and cached on demand.

## Test boundary

The startup runtime tests use Node VM mocks with deliberate network delays. They prove the boot function does not wait for delayed config/SDK/session operations; they are not a live test of the deployed Vercel domain, Supabase Auth/RLS/Storage, or a physical mobile PWA. Browser automation in this environment is blocked from opening the local test server, so no visual browser timing is claimed. The user should still verify first navigation and login after deployment.
