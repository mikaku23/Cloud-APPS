# Cloud-in v3.0.2

## Fast first paint and authentication
- Removed the full-screen splash overlay from the initial HTML. The login page is the first usable screen and is not hidden behind network requests or a timer.
- Removed the full-app `modulepreload` so HTML/CSS can render before the large application module is downloaded and evaluated.
- Login and forgot-password controls are enabled in the initial HTML. Clicking either action joins one shared auth-initialization promise and shows an operation-specific progress message.
- Supabase public configuration and the Supabase JS module begin loading concurrently in the background.
- The boot function no longer waits for configuration, the auth SDK, or persisted-session restoration. It returns after local UI setup.
- Persisted-session lookup and auth-state subscription run after client creation in the background. Session restoration is bounded and cannot hold the login page.
- Failed auth initialization clears its shared promise so the next explicit login attempt can retry.
- Google Fonts are non-blocking and a preconnect is provided for the Supabase SDK CDN.

## PWA cache
- Service Worker precaches only the core app shell and icons.
- Robot expressions and the analytics module are cached on demand, not during installation.
- The analytics module is not even requested during the login first paint; it begins loading after Dashboard is opened.
- The initial assistant robot image is lazy-loaded at low network priority.
- This avoids downloading all robot images during first visit and competing with configuration/auth requests.
- Service Worker update checks run in the background and do not gate the login page.

## Compatibility
- Existing Supabase auth/session persistence remains enabled.
- No database migration or new environment variable is required.
