# Cloud-in v2.2.5 — Test Report

Local checks run with `npm run check:syntax` and `npm run check`.

**Result: 322/322 automated smoke checks passed.**

The v2.2.5 checks cover right-edge alignment when the topbar actions fit, intrinsic-width overflow when they do not, removal of the mobile left-alignment override, and keyboard navigation of the horizontal action rail. The inherited v2.2.4 checks continue to cover media restore verification, backup management, process dialogs, and the other application flows.

Validated locally for this build:
- The topbar action viewport expands into the remaining navbar width instead of shrinking to its content width.
- The action group is right-aligned when it fits; a wider group remains one unwrapped row and can scroll horizontally inside the card.
- Mobile CSS preserves right alignment rather than forcing the controls to the left.
- Keyboard Arrow Left/Right and Home/End keys scroll the action rail when its viewport is focused.
- The v2.2.4 Backup Center, media restore, and operation-progress behavior remains in the release source.
- Versioned app assets and Service Worker cache identify v2.2.5 / `cloudin-shell-v33`.
- ZIP integrity and a fresh extraction are checked before delivery.

**Not covered by local tests:** live browser rendering on every device, physical touch gestures, live restore against the owner's Supabase Storage/database, and the deployed Vercel PWA. These should be visually validated after deployment.
