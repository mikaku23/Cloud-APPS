# Cloud-in architecture

## Runtime

```text
Chrome / PWA
  ├─ HTML + CSS + JavaScript ES modules
  ├─ Supabase Auth client (email + password)
  ├─ Supabase Postgres client (RLS-scoped rows)
  ├─ Supabase Storage client (private buckets + signed URLs)
  └─ Web Crypto API (private album encryption before upload)

Vercel
  ├─ Static site
  ├─ /api/config        public URL + publishable key only
  └─ /api/purge-trash   server-only service-role cleanup, guarded by CRON_SECRET
```

## Data model

- `notes`: owner-scoped note body, title, draft/pinned/archive/trash state.
- `note_attachments`: metadata for files attached to a note; object bytes stay in private Storage.
- `albums`: owner-scoped image/video albums, default/system flags, pinned/archive/trash/encrypted state.
- `photos`: one row per image/video file, linked to an album, with date, MIME, size and lifecycle state.
- `private_vault_settings`: salt, IVs and wrapped random vault key. It does not store the raw PIN/password or recovery answer.

`get_media_days(album_id)` groups active media by `day_key` and returns up to three latest object paths for each day. The browser signs URLs only for the visible cover subset and paginates files when a day is opened.

## Data isolation

All user tables use RLS checks against `auth.uid()`. Storage object paths begin with the owner UUID and policies validate the first path segment. Browser configuration contains only the publishable key. The Cron API is the only component that reads the Supabase service-role key.

## Private album flow

A random 256-bit key encrypts each file with AES-GCM. PIN/password/pattern and the recovery answer derive wrapping keys with PBKDF2/SHA-256. The app stores the wrapped random key in `private_vault_settings`; encrypted file objects are uploaded as `application/octet-stream`. Metadata stays in the database and is not encrypted by this design.

## Retention

Deleting an item sets `deleted_at`. A scheduled Vercel Cron uses a server-only service-role key to remove expired Storage objects and rows once per day. The API requires a separate bearer secret and processes bounded batches to fit a short serverless execution window.
