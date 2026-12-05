# Cloud-in v1.11.0 — AI Robot Companion

- Added a small floating 3D robot companion to the AI assistant, kept visible in a persistent status strip above the message scroller.
- Added 16 transparent WebP expression assets: neutral, joyful, excited, affectionate, curious, thinking, friendly, surprised, wink, confused, angry, sad, sleepy, calm, love, and celebrating.
- Robot mood changes locally based on conversation stage and simple text cues; no emotion label is sent to OpenRouter.
- Assistant replies show a compact matching robot avatar.
- Uses transform-only motion, compact assets, and `prefers-reduced-motion` support.
- Updated Service Worker cache to `cloudin-shell-v24`; robot assets are precached for offline use.
- No database migration or Environment Variable changes are required.

Local project smoke checks: **218/218 passed**.
