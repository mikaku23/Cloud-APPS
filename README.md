# Cloud-in v2.2.5

Cloud-in is a personal cloud PWA built with HTML/CSS/JavaScript, Supabase, Vercel and OpenRouter.

## Upgrade v2.2.5
- The topbar action group stays pushed to the far right when there is enough room, matching the earlier layout.
- If the action row becomes wider than the available space, it overflows inside the navbar glass card and can be scrolled horizontally without wrapping or escaping the card.
- The invisible-scrollbar rail supports touch, trackpad, mouse-wheel conversion, and keyboard Arrow Left/Right plus Home/End.
- All v2.2.4 Backup Center, media restore verification, confirmation dialog, and process checklist behavior is preserved.
- No new Supabase migration or environment variable is required.

## Deploy
Replace repository files with this folder, push to GitHub, and redeploy on Vercel. See `docs/UPGRADE-v2.2.5.md` for the navbar verification steps.
