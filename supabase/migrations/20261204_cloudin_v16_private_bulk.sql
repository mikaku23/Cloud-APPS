-- Cloud-in v1.6.0 migration: private/public media separation + encrypted metadata.
-- Safe to run more than once. Existing rows are preserved.
alter table public.photos add column if not exists private_metadata text;
-- Private metadata retains the original capture date encrypted; the public date columns store only Vault-entry time.
update public.photos set taken_at=created_at, day_key=created_at::date
where is_encrypted=true and private_metadata is not null;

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
    select p.day_key,p.object_path,p.taken_at,p.created_at,
      row_number() over(partition by p.day_key order by p.taken_at desc,p.created_at desc) rn
    from public.photos p
    where p.deleted_at is null and p.is_archived=false
      and p.is_encrypted=coalesce(p_private_only,false)
      and (p_album_id is null or p.album_id=p_album_id)
      and (not coalesce(p_unassigned_only,false) or p.album_id is null)
  ), counts as (
    select r.day_key,count(*)::bigint photo_count,max(r.taken_at) latest_at from ranked r group by r.day_key
  ), covers as (
    select r.day_key,array_agg(r.object_path order by r.taken_at desc,r.created_at desc) cover_paths
    from ranked r where r.rn<=3 group by r.day_key
  )
  select c.day_key,c.photo_count,c.latest_at,coalesce(v.cover_paths,array[]::text[])
  from counts c left join covers v on v.day_key=c.day_key order by c.day_key desc;
$$;
revoke all on function public.get_media_days(uuid,boolean,boolean) from public;
grant execute on function public.get_media_days(uuid,boolean,boolean) to authenticated;

create or replace function public.get_photo_days()
returns table (day_key date, photo_count bigint, latest_at timestamptz, cover_paths text[])
language sql stable security invoker set search_path = public as $$
  select * from public.get_media_days(null,false,false);
$$;
revoke all on function public.get_photo_days() from public;
grant execute on function public.get_photo_days() to authenticated;
