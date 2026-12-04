# Aura Cloud / Cloud-in 1.8.0 — Test Report

**Build:** Aura Cloud 1.8.0 (finance dashboard/report/settings refinement, icon category selector, paginated finance/storage inventory, grounded AI assistant, storage Smart Cleanup, and pinned mixed-content UI).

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
