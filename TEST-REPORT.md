# Aura Cloud v2.0.0 — Test Report

**Pemeriksaan sintaks dan regresi lokal: 249/249 lulus.**

Pemeriksaan meliputi:
- Sintaks JavaScript client/server, Service Worker, config, dan skrip smoke test.
- Struktur HTML, aset ikon/robot/PWA, cache shell, dan berkas wajib.
- Routing, dock, sidebar, gesture, topbar, dan tema.
- OpenRouter server-only, autentikasi Supabase, pemadatan konteks AI JSON-valid, serta perlindungan rahasia.
- Migrasi additive, RLS, note version trigger, backup & restore, paginasi termasuk `private_vault_settings.owner_id`, pemulihan same-account, dan file Storage yang hilang.
- Global search, offline notes queue, deteksi konflik, dashboard widgets, serta security center.
- Finance recurring exactly-once, anchor day bulanan/tahunan, hutang/piutang dengan RPC atomik, kalender, kategori, dan ekspor.
- Duplicate hashing lokal dengan pengecualian Vault dan batas ukuran kandidat.
- PWA manifest, Service Worker, versi aset, dan integritas ZIP.

**Batas verifikasi:** pemeriksaan lokal tidak memvalidasi langsung project Supabase/Storage, API key OpenRouter aktif, Cron Vercel, atau perangkat fisik. Gunakan daftar tes pascadeploy di `docs/UPGRADE-v2.0.0.md`.
