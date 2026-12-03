# Cloud-in architecture

## Runtime

```text
Chrome / PWA
  ├─ HTML + CSS + JavaScript ES modules
  ├─ Supabase Auth client (email + password)
  ├─ Supabase Postgres client (RLS-scoped metadata)
  ├─ Supabase Storage (legacy objects, notes attachments, Private Vault)
  ├─ Google Picker (selected Drive items)
  ├─ Google Photos Picker (selected photo/video import)
  └─ Web Crypto API (Private Vault encryption before upload)

Vercel
  ├─ Static site + service worker
  └─ /api/* → api/router.js       one Hobby-compatible function; dispatches to api/_routes/*
       ├─ config                      public URL/key and Picker browser config only
       ├─ google/drive/*              OAuth, status, short-lived access token, Drive metadata
       ├─ google/photos/*             Picker session lifecycle and selected-media retrieval
       ├─ storage/tigris/*            owner-checked presigned upload/read/delete
       └─ purge-trash                 server-only cleanup guarded by CRON_SECRET

Storage providers
  ├─ Supabase Storage               existing objects and Private Vault
  ├─ Tigris (opt-in)                central private object bucket
  └─ Google Drive                   user's own Google account; bytes remain in Drive
```

## Data model

- `notes`: owner-scoped note body, title, draft/pinned/archive/trash state.
- `note_attachments`: metadata for files attached to a note; object bytes stay in private Supabase Storage.
- `albums`: owner-scoped image/video albums, default/system flags, pinned/archive/trash/encrypted state.
- `photos`: one row per image/video file, linked to an album, with date, MIME, size, lifecycle state, and `bucket_id` provider locator.
- `google_connections`: one row per owner containing Google identity/scopes and an AES-256-GCM encrypted refresh token. Browser roles have no table permissions.
- `cloud_files`: metadata for Google Drive files; file bytes remain in the user's Drive.
- `google_photos_sessions`: owner-bound Picker session IDs and expiry metadata.
- `private_vault_settings`: salt, IVs and wrapped random vault key. It does not store the raw PIN/password or recovery answer.

`get_media_days(album_id)` groups active media by `day_key` and returns up to three latest object paths for each day. The browser signs URLs only for the visible cover subset and paginates files when a day is opened.

## Provider routing

- Existing media rows keep their existing `bucket_id` and object paths.
- `bucket_id='tigris'` means an object in the private Tigris bucket. Backend validates owner UUID prefix and metadata ownership before signing read URLs.
- Other `bucket_id` values are resolved through existing Supabase Storage buckets.
- New regular photo/video uploads use Tigris only when server environment `TIGRIS_ENABLED=true`; otherwise they use the existing Supabase Storage workflow.
- Private Vault files always use Supabase Storage and client-side AES-GCM encryption.
- Google Drive files use `cloud_files` metadata and remain in the user's Drive. Deleting the Cloud-in metadata does not delete the Google Drive original.
- Google Photos Picker imports only items explicitly selected by the user; media bytes are copied into Aura Storage (Tigris when enabled, otherwise Supabase Storage).

## Data isolation

All existing user tables use RLS checks against `auth.uid()`. New Google connection and Picker session tables have RLS enabled, but browser roles are explicitly revoked; Vercel APIs use service role only after verifying the Supabase access token with Auth. Tigris object paths begin with the owner UUID. Presigned URLs are short-lived. Browser config contains only Supabase publishable key, restricted Picker API key, project number, and a Tigris-enabled flag. OAuth Client Secret, Tigris Secret Access Key, refresh-token encryption key, and Supabase service-role key remain server-only.

## Google token lifecycle

The OAuth flow signs a short-lived state value and validates a nonce cookie on callback. Refresh tokens are encrypted with AES-256-GCM before they are stored. The server exchanges refresh tokens for short-lived access tokens; only those short-lived tokens are returned to the authenticated browser for Picker or direct Drive upload. Keep `GOOGLE_TOKEN_ENCRYPTION_KEY` stable: rotating it requires reconnecting Google accounts unless tokens are re-encrypted first.

## Private album flow

A random 256-bit key encrypts each file with AES-GCM. PIN/password/pattern and the recovery answer derive wrapping keys with PBKDF2/SHA-256. The app stores the wrapped random key in `private_vault_settings`; encrypted file objects are uploaded as `application/octet-stream` to Supabase Storage. Metadata stays in the database and is not encrypted by this design.

## Retention

Deleting an item sets `deleted_at`. A scheduled Vercel Cron uses a server-only service-role key to remove expired Supabase/Tigris objects and rows once per day. The API requires a separate bearer secret and processes bounded batches to fit a short serverless execution window.
