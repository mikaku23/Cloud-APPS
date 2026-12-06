# Upgrade Cloud-in v2.2.5

1. Replace the repository contents with this release.
2. Commit and push the changes to GitHub; allow Vercel to deploy.
3. Reopen Cloud-in or refresh the installed PWA. The Service Worker shell cache is now `cloudin-shell-v33` and the app CSS/JS URLs are versioned `v=2.2.5`.
4. Check the navbar at a wide screen: the visible action icons should be pushed to the far right edge of the glass card.
5. Reduce the viewport width until the controls no longer fit. Swipe the action row horizontally (or use a horizontal trackpad, mouse wheel, or focused keyboard controls) and verify the controls remain inside the card and can all be reached.

No SQL migration or environment variable update is required. All Backup Center, media restore, confirmation, and progress-dialog behavior from v2.2.4 is retained.

The automated checks validate the CSS/JS layout rules and keyboard scroll handling. A final visual check on the deployed mobile and desktop layouts is still recommended because browser rendering and physical-device gestures are not fully simulated by the local test suite.
