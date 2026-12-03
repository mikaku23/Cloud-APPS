-- Additive migration for Hybrid Storage (Tigris + Google Drive + Google Photos).
-- Run this once in Supabase SQL Editor after making a database backup.
-- Existing tables, buckets, files, and rows are intentionally not moved or deleted.

begin;

-- Mark the origin of gallery items without changing existing media rows.
alter table public.photos
  add column if not exists source_provider text not null default 'device';

-- OAuth refresh tokens are encrypted by the Vercel backend before they reach this table.
-- No browser role receives direct access to this table; API functions use service_role.
create table if not exists public.google_connections (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  google_email text,
  google_subject text,
  encrypted_refresh_token text not null,
  scope text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Metadata only for files that remain in the user's Google Drive.
-- The file bytes are never copied to Supabase or Tigris by this table.
create table if not exists public.cloud_files (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  provider text not null check (provider in ('google_drive')),
  source_provider text not null default 'google_picker',
  external_file_id text not null,
  external_url text,
  file_name text not null,
  mime_type text not null default 'application/octet-stream',
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  created_at timestamptz not null default now(),
  unique(owner_id, provider, external_file_id)
);

-- Tracks Google Photos Picker sessions so one account cannot inspect another
-- user's session by guessing a session ID.
create table if not exists public.google_photos_sessions (
  session_id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  expire_time timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists cloud_files_owner_created_idx
  on public.cloud_files(owner_id, created_at desc);
create index if not exists google_photos_sessions_owner_idx
  on public.google_photos_sessions(owner_id, created_at desc);

alter table public.google_connections enable row level security;
alter table public.cloud_files enable row level security;
alter table public.google_photos_sessions enable row level security;

-- Do not expose OAuth refresh tokens or provider session identifiers through
-- direct browser queries. All access is mediated by authenticated Vercel APIs.
revoke all on table public.google_connections from anon, authenticated;
revoke all on table public.cloud_files from anon, authenticated;
revoke all on table public.google_photos_sessions from anon, authenticated;
grant all on table public.google_connections to service_role;
grant all on table public.cloud_files to service_role;
grant all on table public.google_photos_sessions to service_role;

commit;
