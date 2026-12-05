# Cloud-in v2.2.1 — Test Report

**Local automated checks: 283/283 smoke checks passed.**

- JavaScript syntax checks passed for the browser app, configuration, API endpoints and Service Worker.
- Regression checks cover topbar order; bucket-aware gallery image/video previews; Delete All Data preserving the cloud backup catalog/bucket and authentication session while clearing app tables, offline IndexedDB and app preferences; `Backup` terminology; cloud backup per-item and bulk deletion; process dialog locks; album mapping during restore; and Android/browser Back history.
- ZIP integrity is checked and smoke tests are re-run against the extracted ZIP contents.

These local tests do not replace live Supabase Auth/RLS/Storage, Vercel deployment, browser/PWA, or physical mobile tests. Use a disposable account and a verified cloud backup for destructive Delete All Data and restore tests.
