# Mobile navigation fix — v1.8.3

This patch addresses Finance and Assistant sidebar navigation on mobile.

## What changed

- Sidebar link taps are handled once in a capture-phase document listener. This prevents later legacy delegated listeners from processing the same navigation click.
- The hamburger button is handled by the same mobile capture listener and updates `aria-expanded`.
- Finance and Assistant routes now use one deterministic router that explicitly hides every other `.view-panel` and shows exactly the selected panel.
- The Finance dashboard resets to its root page when entered from another application section.
- Service-worker cache version is now `cloudin-shell-v12`.
- HTML asset URLs include `?v=1.8.3` so browsers with the previous one-hour JS/CSS cache do not continue using v1.8.1 assets.

## Upgrade

1. Replace the deployed repository contents with this archive's `aura-cloud/` folder contents.
2. Commit and push the changes.
3. Wait for the new Vercel deployment to become Ready.
4. First test the deployed URL in a normal Chrome tab. This separates application navigation from an installed PWA's cached state.
5. If the normal tab works but the installed PWA does not, uninstall the old PWA, clear the site's stored data/cache in Chrome, reopen the deployed URL, sign in, and install it again.

No Supabase migration or environment-variable change is required for this patch.

## Verification

- JavaScript syntax checks pass.
- Project smoke suite: 134 checks pass.
- ZIP extraction and integrity checks pass.
- Live Supabase, real mobile-browser interaction, and Vercel deployment must still be verified using the owner's account/device.
