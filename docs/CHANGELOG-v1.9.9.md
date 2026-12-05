# Cloud-in v1.9.9 — PWA orientation and adaptive icon fix

- Set installed PWA orientation to `portrait-primary` to prevent launch orientation switching on portrait-first phones.
- Added dedicated `cloudin-maskable-192.png` and `cloudin-maskable-512.png` safe-area icons. Existing Cloud-in artwork is inset on a full-bleed dark background so Android adaptive masks do not cut the artwork.
- Updated manifest icons and Apple touch icon to use the mask-safe artwork.
- Added Android standalone web-app capability metadata.
- Bumped Service Worker cache to `cloudin-shell-v22` and CSS/JS asset URLs to `1.9.9`.
- No database migration or Environment Variable changes are required.

After deployment, remove the existing PWA from the phone and install it again from Chrome so Android regenerates the launcher icon and orientation metadata.
