-- AURA Cloud: private notes + photo storage
-- Run the entire file in Supabase SQL Editor using the project's database owner.
-- No service_role key is required by the browser application.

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

create index if not exists notes_owner_updated_idx on public.notes (owner_id, updated_at desc);
create index if not exists notes_owner_state_idx on public.notes (owner_id, is_archived, is_draft, deleted_at);
create index if not exists note_attachments_note_idx on public.note_attachments (owner_id, note_id, created_at);
create index if not exists photos_owner_day_taken_idx on public.photos (owner_id, day_key desc, taken_at desc);

create or replace function public.aura_set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists notes_set_updated_at on public.notes;
create trigger notes_set_updated_at
before update on public.notes
for each row execute function public.aura_set_updated_at();

alter table public.notes enable row level security;
alter table public.note_attachments enable row level security;
alter table public.photos enable row level security;

grant select, insert, update, delete on public.notes to authenticated;
grant select, insert, update, delete on public.note_attachments to authenticated;
grant select, insert, update, delete on public.photos to authenticated;

-- Notes: every authenticated user can access only rows that they own.
drop policy if exists "aura_notes_select_own" on public.notes;
create policy "aura_notes_select_own" on public.notes
for select to authenticated using (owner_id = auth.uid());

drop policy if exists "aura_notes_insert_own" on public.notes;
create policy "aura_notes_insert_own" on public.notes
for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists "aura_notes_update_own" on public.notes;
create policy "aura_notes_update_own" on public.notes
for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

drop policy if exists "aura_notes_delete_own" on public.notes;
create policy "aura_notes_delete_own" on public.notes
for delete to authenticated using (owner_id = auth.uid());

-- Note attachments must belong to the signed-in owner and to one of their notes.
drop policy if exists "aura_note_attachments_select_own" on public.note_attachments;
create policy "aura_note_attachments_select_own" on public.note_attachments
for select to authenticated using (
  owner_id = auth.uid()
  and object_path like (auth.uid()::text || '/%')
  and exists (select 1 from public.notes n where n.id = note_id and n.owner_id = auth.uid())
);

drop policy if exists "aura_note_attachments_insert_own" on public.note_attachments;
create policy "aura_note_attachments_insert_own" on public.note_attachments
for insert to authenticated with check (
  owner_id = auth.uid()
  and object_path like (auth.uid()::text || '/%')
  and exists (select 1 from public.notes n where n.id = note_id and n.owner_id = auth.uid())
);

drop policy if exists "aura_note_attachments_update_own" on public.note_attachments;
create policy "aura_note_attachments_update_own" on public.note_attachments
for update to authenticated using (owner_id = auth.uid()) with check (
  owner_id = auth.uid()
  and object_path like (auth.uid()::text || '/%')
  and exists (select 1 from public.notes n where n.id = note_id and n.owner_id = auth.uid())
);

drop policy if exists "aura_note_attachments_delete_own" on public.note_attachments;
create policy "aura_note_attachments_delete_own" on public.note_attachments
for delete to authenticated using (owner_id = auth.uid());

-- Photo metadata is private to its owner.
drop policy if exists "aura_photos_select_own" on public.photos;
create policy "aura_photos_select_own" on public.photos
for select to authenticated using (owner_id = auth.uid());

drop policy if exists "aura_photos_insert_own" on public.photos;
create policy "aura_photos_insert_own" on public.photos
for insert to authenticated with check (owner_id = auth.uid() and object_path like (auth.uid()::text || '/%'));

drop policy if exists "aura_photos_update_own" on public.photos;
create policy "aura_photos_update_own" on public.photos
for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid() and object_path like (auth.uid()::text || '/%'));

drop policy if exists "aura_photos_delete_own" on public.photos;
create policy "aura_photos_delete_own" on public.photos
for delete to authenticated using (owner_id = auth.uid());

-- Private buckets: object paths always begin with the authenticated user's UUID.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'cloud-photos', 'cloud-photos', false, 52428800,
  array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','image/avif']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 52428800,
  allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit)
values ('note-attachments', 'note-attachments', false, 26214400)
on conflict (id) do update set public = false, file_size_limit = 26214400;

drop policy if exists "aura_photo_objects_select_own" on storage.objects;
create policy "aura_photo_objects_select_own" on storage.objects
for select to authenticated using (
  bucket_id = 'cloud-photos' and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "aura_photo_objects_insert_own" on storage.objects;
create policy "aura_photo_objects_insert_own" on storage.objects
for insert to authenticated with check (
  bucket_id = 'cloud-photos' and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "aura_photo_objects_update_own" on storage.objects;
create policy "aura_photo_objects_update_own" on storage.objects
for update to authenticated using (
  bucket_id = 'cloud-photos' and (storage.foldername(name))[1] = auth.uid()::text
) with check (
  bucket_id = 'cloud-photos' and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "aura_photo_objects_delete_own" on storage.objects;
create policy "aura_photo_objects_delete_own" on storage.objects
for delete to authenticated using (
  bucket_id = 'cloud-photos' and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "aura_note_objects_select_own" on storage.objects;
create policy "aura_note_objects_select_own" on storage.objects
for select to authenticated using (
  bucket_id = 'note-attachments' and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "aura_note_objects_insert_own" on storage.objects;
create policy "aura_note_objects_insert_own" on storage.objects
for insert to authenticated with check (
  bucket_id = 'note-attachments' and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "aura_note_objects_update_own" on storage.objects;
create policy "aura_note_objects_update_own" on storage.objects
for update to authenticated using (
  bucket_id = 'note-attachments' and (storage.foldername(name))[1] = auth.uid()::text
) with check (
  bucket_id = 'note-attachments' and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "aura_note_objects_delete_own" on storage.objects;
create policy "aura_note_objects_delete_own" on storage.objects
for delete to authenticated using (
  bucket_id = 'note-attachments' and (storage.foldername(name))[1] = auth.uid()::text
);

-- Daily gallery overview: exact photo count + paths of the latest three photos per day.
-- SECURITY INVOKER ensures the caller's RLS policies on public.photos are respected.
create or replace function public.get_photo_days()
returns table (
  day_key date,
  photo_count bigint,
  latest_at timestamptz,
  cover_paths text[]
)
language sql
stable
security invoker
set search_path = public
as $$
  with ranked as (
    select p.day_key, p.object_path, p.taken_at, p.created_at,
      row_number() over (partition by p.day_key order by p.taken_at desc, p.created_at desc) as rn
    from public.photos p
  ), counts as (
    select r.day_key, count(*)::bigint as photo_count, max(r.taken_at) as latest_at
    from ranked r
    group by r.day_key
  ), covers as (
    select r.day_key, array_agg(r.object_path order by r.taken_at desc, r.created_at desc) as cover_paths
    from ranked r
    where r.rn <= 3
    group by r.day_key
  )
  select c.day_key, c.photo_count, c.latest_at, coalesce(v.cover_paths, array[]::text[])
  from counts c
  left join covers v on v.day_key = c.day_key
  order by c.day_key desc;
$$;

revoke all on function public.get_photo_days() from public;
grant execute on function public.get_photo_days() to authenticated;

-- Verify RLS is active. Do not disable these policies in production.
select schemaname, tablename, rowsecurity
from pg_tables
where schemaname = 'public'
  and tablename in ('notes', 'note_attachments', 'photos')
order by tablename;
