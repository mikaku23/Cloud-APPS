# Aura Cloud / Cloud-in 1.8.3 — Test Report

**Build:** Aura Cloud 1.8.3 (finance dashboard/report/settings refinement, icon category selector, paginated finance/storage inventory, grounded AI assistant, storage Smart Cleanup, and pinned mixed-content UI).

## Local checks performed

- `npm run check:syntax`: passed for the app, client config, Vercel API handlers, and service worker.
- `npm run check`: **124 assertions passed**.
- Finance transaction modal renders dynamic icon-category cards; changing transaction type refreshes the matching category set and selected value.
- Finance history pagination continues until a final short page and sorts by transaction timestamp and ID.
- Finance dashboard, report period filters (day/week/month/year/custom), finance settings, category icon upload, safe transaction reversal, and budget placement are checked by source-level assertions.
- Storage inventory reads all pages of media, note attachments, and notes. AI local note search can find/open records beyond the first 600 UI records. AI cleanup candidates exclude encrypted Vault entries and require manual selection and confirmation before moving to Trash.
- Assistant is server-side, verifies the Supabase session, uses `OPENROUTER_API_KEY` only on the server, and instructs the model not to invent data.
- ZIP integrity and post-extraction project checks are required during packaging.

## Not claimed as live-tested

This workspace does not have the owner's live Supabase credentials, OpenRouter key, Vercel project, or physical devices. The following require post-deployment acceptance testing:

1. Supabase Authentication, RLS, Storage policies, and existing data.
2. Finance wallet/transaction RPC operations against the live database, including transfer and reversal.
3. OpenRouter response, rate limits, and real AI accuracy using the deployed user's live context.
4. Actual file upload, Smart Cleanup inventory completeness, Trash actions, and scheduled Vercel Cron.
5. PWA installation and responsive visual inspection on real Android/iOS/tablet/desktop browsers.

A passing local check verifies source structure and static behavior; it does not prove the connected cloud services or physical device experience have passed.


## v1.8.3 mobile navigation regression

- Added explicit view routing for the Finance and Assistant panels.
- Finance navigation now loads Supabase finance records and renders the selected dashboard after completion.
- Assistant navigation reveals the chat panel, hydrates icons, and scrolls to the newest message.
- Mobile device preview keeps the sidebar available as an off-canvas drawer, including Finance and Assistant links.
- Main navigation marks a click as handled so the later Finance/Assistant action listener does not dispatch the same route a second time.
- Service worker cache changed to `cloudin-shell-v10`.


**Final regression result:** `npm run check` passed with 129 checks; `npm run check:syntax` passed. The test suite includes explicit Finance/Assistant view routing and Mobile device-preview sidebar drawer checks. Live Supabase/OpenRouter/Vercel and physical-device behaviour still require deployment verification.


## Mobile navigation patch v1.8.3
- Added one capture-phase tap owner for sidebar links and hamburger toggle.
- Removed the later duplicate Finance/Assistant navigation delegate.
- Made the Finance/Assistant router set visibility for every view panel explicitly.
- Bumped the PWA shell cache to cloudin-shell-v12 to avoid stale app-shell assets.


## v1.8.3 — Root-cause fix for Finance/AI navigation
- Root cause: `buildAssistantContext = function`, `appendAssistantMessage = function`, and `askAssistant = async function` were implicit assignments in an ES Module. Strict mode throws `ReferenceError` at the first assignment, aborting execution before the final router and mobile sidebar handlers are registered. Earlier UI smoke checks did not execute the module in a browser and therefore missed this runtime error.
- Fixed all three as function declarations and added regression assertions to `scripts/smoke-check.mjs`.
- Browser runtime smoke test: Chromium mobile viewport (390×844), mock Supabase session/data. Sidebar drawer opened; tapping Keuangan showed `#financeView` and hid `#assistantView`; tapping Asisten AI showed `#assistantView` and hid `#financeView`. No page errors occurred in the test run.
- Live Supabase/OpenRouter/Vercel and physical Android/iOS testing still require the owner's deployed credentials and device.
