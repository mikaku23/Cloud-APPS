# Cloud-in v1.11.0 — AI Robot Companion Test Report

**Local smoke checks: 218/218 passed.**

Validated:
- JavaScript syntax for the browser app and Vercel API functions.
- AI robot hero header remains mounted outside the scrollable message list.
- Sixteen expression states and matching transparent WebP image assets.
- Local mood transitions for prompt composition, thinking, success, clarification, finance warnings, and errors.
- Compact robot avatar on assistant replies; user messages remain unchanged.
- Indonesian/English robot captions.
- Robot assets are included in the Service Worker shell for offline use.
- Transform-only animation and `prefers-reduced-motion` support.
- PWA cache/versioned asset references and package integrity.

All sixteen robot WebP files are 160×160 RGBA assets, individually below 30 KB; their combined size is approximately 256 KB.

This report covers source-level and local smoke tests. Live Supabase/OpenRouter requests and physical-device visual performance still require deployment verification.
