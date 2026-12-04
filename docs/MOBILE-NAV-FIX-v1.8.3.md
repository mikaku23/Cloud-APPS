# Mobile Finance/AI navigation — v1.8.3

## Root cause
The v1.8.0–v1.8.2 app module assigned `buildAssistantContext`, `appendAssistantMessage`, and `askAssistant` without declaring them. JavaScript ES Modules execute in strict mode; the first assignment raised `ReferenceError`, aborting execution before the Finance/Assistant router and mobile navigation capture handler were registered.

## Fix
All three helpers are now declared as functions. The PWA shell cache is `cloudin-shell-v12`, and HTML asset URLs use `?v=1.8.3` to force browsers/PWA installations to fetch the corrected module.

## Verified locally
Chromium mobile viewport with a mock Supabase client: open sidebar → tap Keuangan → Finance panel is visible; open sidebar → tap Asisten AI → Assistant panel is visible. No JavaScript runtime errors were reported.

Live Supabase, OpenRouter, Vercel deployment, and physical-device acceptance tests remain required after deployment.
