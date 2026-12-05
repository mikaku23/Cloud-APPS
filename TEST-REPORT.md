# Cloud-in v1.10.0 — Test Report

This release removes the square tile from the application launch icon.

Validated locally:
- New cloud-only icon assets are transparent RGBA PNG files at 192px and 512px.
- PWA manifest contains separate `any` transparent icons and `maskable` safe-area icons.
- Custom launch splash uses the transparent 512px symbol with no border or square background.
- Favicon and Apple touch icon use transparent cloud symbol assets.
- Service Worker precaches all new icon assets and cache version is updated.
- JavaScript syntax, project smoke checks, ZIP integrity, and post-extraction checks.

Actual Android WebAPK launcher/splash appearance must be confirmed after deployment and reinstalling the PWA on the physical device.
