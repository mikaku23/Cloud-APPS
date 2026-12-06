# Upgrade to Cloud-in v3.0.2

1. Replace the repository contents with this `aura-cloud` directory.
2. Commit and push the complete folder.
3. Open the deployed site in a regular browser tab once so the new Service Worker can update.
4. Close and reopen the installed PWA.

No SQL migration or environment variable change is required.

## Startup behavior

The login page is rendered immediately from the HTML and is not covered by a full-screen splash. Authentication setup runs in the background. The login action waits for that shared setup only after the user presses **Masuk**; the forgot-password action does the same when requested. Persisted-session restoration is detached from first paint, so a slow network cannot keep the initial screen in a loading state.

If Vercel configuration or the Supabase SDK CDN is unreachable, the login screen remains usable as a UI and displays a clear connection error. Authentication itself still requires the configuration and SDK to become available.
