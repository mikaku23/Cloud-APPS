-- CLOUD-IN: private notes, albums, media library, and client-side encrypted vault.
-- Safe migration for an existing AURA Cloud database: existing notes and photos are retained.
-- Run this complete script in Supabase SQL Editor as the project owner.

create extension if not exists pgcrypto;

-- Notes
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null default '',
  body_html text not null default '',
  is_draft boolean not null default true,
  is_pinned boolean not null default false,
  is_archived boolean not null default false,
  deleted_at timestamptz,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.note_attachments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  note_id uuid not null references public.notes(id) on delete cascade,
  object_path text not null unique,
  file_name text not null,
  mime_type text not null default 'application/octet-stream',
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  created_at timestamptz not null default now()
);

-- Albums: two system albums are created per account by the client (Foto and Video).
create table if not exists public.albums (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  media_type text not null check (media_type in ('image','video')),
  is_system boolean not null default false,
  is_pinned boolean not null default false,
  is_archived boolean not null default false,
  deleted_at timestamptz,
  is_encrypted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id, name, media_type)
);

-- Backwards-compatible media table name (photos). It now stores both images and videos.
create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  object_path text not null unique,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  taken_at timestamptz not null default now(),
  day_key date not null,
  created_at timestamptz not null default now()
);

alter table public.photos add column if not exists album_id uuid references public.albums(id) on delete set null;
alter table public.photos add column if not exists media_type text not null default 'image';
alter table public.photos add column if not exists is_pinned boolean not null default false;
alter table public.photos add column if not exists is_archived boolean not null default false;
alter table public.photos add column if not exists deleted_at timestamptz;
alter table public.photos add column if not exists is_encrypted boolean not null default false;
alter table public.photos add column if not exists private_metadata text;
-- Private metadata retains the original capture date encrypted; the public date columns store only Vault-entry time.
update public.photos set taken_at=created_at, day_key=created_at::date
where is_encrypted=true and private_metadata is not null;
alter table public.photos add column if not exists bucket_id text not null default 'cloud-media';
alter table public.photos drop constraint if exists photos_media_type_check;
alter table public.photos add constraint photos_media_type_check check (media_type in ('image','video'));
-- Existing objects remain in the original private bucket.
update public.photos set bucket_id = 'cloud-photos' where bucket_id = 'cloud-media' and object_path not like '%/media/%';

-- Store only wrapped encryption keys. PIN/password/recovery answers are never stored in plaintext.
create table if not exists public.private_vault_settings (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  credential_mode text not null default 'pin' check (credential_mode in ('pin','password','pattern')),
  key_salt text not null,
  key_iv text not null,
  wrapped_key text not null,
  recovery_question text not null,
  recovery_salt text not null,
  recovery_iv text not null,
  recovery_wrapped_key text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists notes_owner_updated_idx on public.notes (owner_id, updated_at desc);
create index if not exists notes_owner_state_idx on public.notes (owner_id, is_archived, is_draft, deleted_at);
create index if not exists note_attachments_note_idx on public.note_attachments (owner_id, note_id, created_at);
create index if not exists albums_owner_type_idx on public.albums (owner_id, media_type, is_archived, deleted_at);
create index if not exists media_owner_album_day_idx on public.photos (owner_id, album_id, day_key desc, taken_at desc);
create index if not exists media_owner_state_idx on public.photos (owner_id, is_archived, deleted_at, is_pinned);

-- Preserve media uploaded by the previous AURA Cloud version: assign old loose photos to the Foto album.
insert into public.albums (owner_id, name, media_type, is_system, is_pinned)
select distinct p.owner_id, 'Foto', 'image', true, true
from public.photos p
on conflict (owner_id, name, media_type) do nothing;
update public.photos p
set album_id = a.id, media_type = 'image', bucket_id = 'cloud-photos'
from public.albums a
where p.album_id is null and a.owner_id = p.owner_id and a.name = 'Foto' and a.media_type = 'image';

create or replace function public.cloudin_set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin new.updated_at = now(); return new; end;
$$;

drop trigger if exists notes_set_updated_at on public.notes;
create trigger notes_set_updated_at before update on public.notes for each row execute function public.cloudin_set_updated_at();
drop trigger if exists albums_set_updated_at on public.albums;
create trigger albums_set_updated_at before update on public.albums for each row execute function public.cloudin_set_updated_at();
drop trigger if exists vault_settings_set_updated_at on public.private_vault_settings;
create trigger vault_settings_set_updated_at before update on public.private_vault_settings for each row execute function public.cloudin_set_updated_at();

alter table public.notes enable row level security;
alter table public.note_attachments enable row level security;
alter table public.albums enable row level security;
alter table public.photos enable row level security;
alter table public.private_vault_settings enable row level security;

grant select, insert, update, delete on public.notes to authenticated;
grant select, insert, update, delete on public.note_attachments to authenticated;
grant select, insert, update, delete on public.albums to authenticated;
grant select, insert, update, delete on public.photos to authenticated;
grant select, insert, update, delete on public.private_vault_settings to authenticated;

-- Notes policies
drop policy if exists "aura_notes_select_own" on public.notes;
create policy "aura_notes_select_own" on public.notes for select to authenticated using (owner_id = auth.uid());
drop policy if exists "aura_notes_insert_own" on public.notes;
create policy "aura_notes_insert_own" on public.notes for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists "aura_notes_update_own" on public.notes;
create policy "aura_notes_update_own" on public.notes for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "aura_notes_delete_own" on public.notes;
create policy "aura_notes_delete_own" on public.notes for delete to authenticated using (owner_id = auth.uid());

-- Note attachments policies
drop policy if exists "aura_note_attachments_select_own" on public.note_attachments;
create policy "aura_note_attachments_select_own" on public.note_attachments for select to authenticated using (owner_id = auth.uid() and object_path like (auth.uid()::text || '/%') and exists (select 1 from public.notes n where n.id = note_id and n.owner_id = auth.uid()));
drop policy if exists "aura_note_attachments_insert_own" on public.note_attachments;
create policy "aura_note_attachments_insert_own" on public.note_attachments for insert to authenticated with check (owner_id = auth.uid() and object_path like (auth.uid()::text || '/%') and exists (select 1 from public.notes n where n.id = note_id and n.owner_id = auth.uid()));
drop policy if exists "aura_note_attachments_update_own" on public.note_attachments;
create policy "aura_note_attachments_update_own" on public.note_attachments for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid() and exists (select 1 from public.notes n where n.id = note_id and n.owner_id = auth.uid()));
drop policy if exists "aura_note_attachments_delete_own" on public.note_attachments;
create policy "aura_note_attachments_delete_own" on public.note_attachments for delete to authenticated using (owner_id = auth.uid());

-- Album policies
drop policy if exists "cloudin_albums_select_own" on public.albums;
create policy "cloudin_albums_select_own" on public.albums for select to authenticated using (owner_id = auth.uid());
drop policy if exists "cloudin_albums_insert_own" on public.albums;
create policy "cloudin_albums_insert_own" on public.albums for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists "cloudin_albums_update_own" on public.albums;
create policy "cloudin_albums_update_own" on public.albums for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "cloudin_albums_delete_own" on public.albums;
create policy "cloudin_albums_delete_own" on public.albums for delete to authenticated using (owner_id = auth.uid());

-- Media policies
drop policy if exists "aura_photos_select_own" on public.photos;
create policy "aura_photos_select_own" on public.photos for select to authenticated using (owner_id = auth.uid());
drop policy if exists "aura_photos_insert_own" on public.photos;
create policy "aura_photos_insert_own" on public.photos for insert to authenticated with check (owner_id = auth.uid() and object_path like (auth.uid()::text || '/%'));
drop policy if exists "aura_photos_update_own" on public.photos;
create policy "aura_photos_update_own" on public.photos for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid() and object_path like (auth.uid()::text || '/%'));
drop policy if exists "aura_photos_delete_own" on public.photos;
create policy "aura_photos_delete_own" on public.photos for delete to authenticated using (owner_id = auth.uid());

-- Vault settings: only the owner may read/update the wrapped keys.
drop policy if exists "cloudin_vault_select_own" on public.private_vault_settings;
create policy "cloudin_vault_select_own" on public.private_vault_settings for select to authenticated using (owner_id = auth.uid());
drop policy if exists "cloudin_vault_insert_own" on public.private_vault_settings;
create policy "cloudin_vault_insert_own" on public.private_vault_settings for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists "cloudin_vault_update_own" on public.private_vault_settings;
create policy "cloudin_vault_update_own" on public.private_vault_settings for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "cloudin_vault_delete_own" on public.private_vault_settings;
create policy "cloudin_vault_delete_own" on public.private_vault_settings for delete to authenticated using (owner_id = auth.uid());

-- Both buckets are private. The old bucket is kept for backwards compatibility.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cloud-media', 'cloud-media', false, 104857600, array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','image/avif','video/mp4','video/webm','video/quicktime','video/3gpp','application/octet-stream'])
on conflict (id) do update set public = false, file_size_limit = 104857600, allowed_mime_types = excluded.allowed_mime_types;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cloud-photos', 'cloud-photos', false, 104857600, array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','image/avif','video/mp4','video/webm','video/quicktime','video/3gpp'])
on conflict (id) do update set public = false, file_size_limit = 104857600, allowed_mime_types = excluded.allowed_mime_types;
insert into storage.buckets (id, name, public, file_size_limit)
values ('note-attachments', 'note-attachments', false, 26214400)
on conflict (id) do update set public = false, file_size_limit = 26214400;

-- Cloud media objects in the two compatible buckets.
drop policy if exists "cloudin_media_select_own" on storage.objects;
create policy "cloudin_media_select_own" on storage.objects for select to authenticated using (bucket_id in ('cloud-media','cloud-photos') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "cloudin_media_insert_own" on storage.objects;
create policy "cloudin_media_insert_own" on storage.objects for insert to authenticated with check (bucket_id in ('cloud-media','cloud-photos') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "cloudin_media_update_own" on storage.objects;
create policy "cloudin_media_update_own" on storage.objects for update to authenticated using (bucket_id in ('cloud-media','cloud-photos') and (storage.foldername(name))[1] = auth.uid()::text) with check (bucket_id in ('cloud-media','cloud-photos') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "cloudin_media_delete_own" on storage.objects;
create policy "cloudin_media_delete_own" on storage.objects for delete to authenticated using (bucket_id in ('cloud-media','cloud-photos') and (storage.foldername(name))[1] = auth.uid()::text);

-- Note attachment objects.
drop policy if exists "aura_note_objects_select_own" on storage.objects;
create policy "aura_note_objects_select_own" on storage.objects for select to authenticated using (bucket_id = 'note-attachments' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "aura_note_objects_insert_own" on storage.objects;
create policy "aura_note_objects_insert_own" on storage.objects for insert to authenticated with check (bucket_id = 'note-attachments' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "aura_note_objects_update_own" on storage.objects;
create policy "aura_note_objects_update_own" on storage.objects for update to authenticated using (bucket_id = 'note-attachments' and (storage.foldername(name))[1] = auth.uid()::text) with check (bucket_id = 'note-attachments' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "aura_note_objects_delete_own" on storage.objects;
create policy "aura_note_objects_delete_own" on storage.objects for delete to authenticated using (bucket_id = 'note-attachments' and (storage.foldername(name))[1] = auth.uid()::text);

-- Daily overview for image and video album contents. RLS still applies to public.photos.
drop function if exists public.get_photo_days();
drop function if exists public.get_media_days(uuid);
create or replace function public.get_media_days(
  p_album_id uuid default null,
  p_private_only boolean default false,
  p_unassigned_only boolean default false
)
returns table (day_key date, photo_count bigint, latest_at timestamptz, cover_paths text[])
language sql stable security invoker set search_path = public as $$
  with ranked as (
    select p.day_key, p.object_path, p.taken_at, p.created_at,
      row_number() over (partition by p.day_key order by p.taken_at desc, p.created_at desc) as rn
    from public.photos p
    where p.deleted_at is null and p.is_archived = false
      and p.is_encrypted = coalesce(p_private_only, false)
      and (p_album_id is null or p.album_id = p_album_id)
      and (not coalesce(p_unassigned_only, false) or p.album_id is null)
  ), counts as (
    select r.day_key, count(*)::bigint as photo_count, max(r.taken_at) as latest_at
    from ranked r group by r.day_key
  ), covers as (
    select r.day_key, array_agg(r.object_path order by r.taken_at desc, r.created_at desc) as cover_paths
    from ranked r where r.rn <= 3 group by r.day_key
  )
  select c.day_key, c.photo_count, c.latest_at, coalesce(v.cover_paths, array[]::text[])
  from counts c left join covers v on v.day_key = c.day_key order by c.day_key desc;
$$;
revoke all on function public.get_media_days(uuid,boolean,boolean) from public;
grant execute on function public.get_media_days(uuid,boolean,boolean) to authenticated;

-- Legacy RPC remains public-only; encrypted rows are never mixed into ordinary galleries.
create or replace function public.get_photo_days()
returns table (day_key date, photo_count bigint, latest_at timestamptz, cover_paths text[])
language sql stable security invoker set search_path = public as $$
  select * from public.get_media_days(null, false, false);
$$;
revoke all on function public.get_photo_days() from public;
grant execute on function public.get_photo_days() to authenticated;

-- RLS status check
select schemaname, tablename, rowsecurity from pg_tables
where schemaname='public' and tablename in ('notes','note_attachments','albums','photos','private_vault_settings')
order by tablename;


-- The cloud-media bucket stores regular image/video files and encrypted objects.
update storage.buckets
set public = false,
    file_size_limit = 104857600,
    allowed_mime_types = array[
      'image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','image/avif',
      'video/mp4','video/webm','video/quicktime','video/3gpp','video/x-matroska',
      'application/octet-stream'
    ]
where id in ('cloud-media','cloud-photos');

