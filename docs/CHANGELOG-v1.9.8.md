# Cloud-in v1.9.8

- Changed the Progressive Web App installation label from `Aura Cloud` / `Aura` to `Cloud-in` in both `name` and `short_name` within `manifest.webmanifest`.
- Kept browser title and Apple mobile web app title as `Cloud-in`.
- Bumped the Service Worker cache to `cloudin-shell-v21` and updated CSS/JS/config/favicon asset versions to `1.9.8` so clients fetch the updated app shell.
- No database migration or environment variable changes are required.

After deploying, Android Chrome may retain the old name for an already-installed PWA. Remove the existing home-screen installation and install the site again from Chrome to refresh its name and icon metadata.
