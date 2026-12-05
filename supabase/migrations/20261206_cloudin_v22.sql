-- Cloud-in v2.2 additive migration.
-- Safe for existing v2.0 data: adds duplicate metadata and idempotent offline finance requests.
create extension if not exists pgcrypto;

alter table public.photos
  add column if not exists duplicate_status text not null default 'normal',
  add column if not exists duplicate_sha256 text,
  add column if not exists duplicate_of uuid,
  add column if not exists restore_backup_id uuid,
  add column if not exists restore_source_id uuid;
do $$ begin
  if not exists (select 1 from pg_constraint where conname='photos_duplicate_status_check' and conrelid='public.photos'::regclass) then
    alter table public.photos add constraint photos_duplicate_status_check check(duplicate_status in ('normal','duplicate','restored_duplicate','unverified'));
  end if;
end $$;
create index if not exists photos_owner_duplicate_hash_idx on public.photos(owner_id,duplicate_sha256) where duplicate_sha256 is not null;
create index if not exists photos_owner_duplicate_status_idx on public.photos(owner_id,duplicate_status);
create unique index if not exists photos_restore_source_uidx on public.photos(owner_id,restore_backup_id,restore_source_id) where restore_backup_id is not null and restore_source_id is not null;

alter table public.note_attachments
  add column if not exists restore_backup_id uuid,
  add column if not exists restore_source_id uuid;
create unique index if not exists note_attachments_restore_source_uidx on public.note_attachments(owner_id,restore_backup_id,restore_source_id) where restore_backup_id is not null and restore_source_id is not null;

alter table public.finance_transactions add column if not exists client_request_id uuid;
create unique index if not exists finance_transactions_owner_client_request_uidx on public.finance_transactions(owner_id,client_request_id) where client_request_id is not null;

alter table public.cloudin_backups
  add column if not exists app_version text not null default '2.0.0',
  add column if not exists format_version integer not null default 2,
  add column if not exists schema_version integer not null default 2,
  add column if not exists object_count integer not null default 0,
  add column if not exists missing_object_count integer not null default 0,
  add column if not exists metadata jsonb not null default '{}'::jsonb,
  add column if not exists status text not null default 'ready';

-- Idempotent wrapper: repeated offline retries with the same request UUID cannot debit/credit twice.
create or replace function public.finance_apply_transaction_idempotent(
  p_client_request_id uuid,p_wallet_id uuid,p_type text,p_amount numeric,p_category text,p_title text,
  p_note text default null,p_transaction_at timestamptz default now(),p_transfer_wallet_id uuid default null,p_adjusted_balance numeric default null
) returns uuid language plpgsql security invoker set search_path=public as $$
declare v_owner uuid:=auth.uid(); v_existing uuid; v_created uuid;
begin
  if v_owner is null then raise exception 'Authentication required'; end if;
  if p_client_request_id is null then raise exception 'Client request ID is required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_owner::text||':'||p_client_request_id::text,0));
  select id into v_existing from public.finance_transactions where owner_id=v_owner and client_request_id=p_client_request_id;
  if v_existing is not null then return v_existing; end if;
  v_created:=public.finance_apply_transaction(p_wallet_id,p_type,p_amount,p_category,p_title,p_note,p_transaction_at,p_transfer_wallet_id,p_adjusted_balance);
  update public.finance_transactions set client_request_id=p_client_request_id where id=v_created and owner_id=v_owner;
  return v_created;
end $$;
revoke all on function public.finance_apply_transaction_idempotent(uuid,uuid,text,numeric,text,text,text,timestamptz,uuid,numeric) from public;
grant execute on function public.finance_apply_transaction_idempotent(uuid,uuid,text,numeric,text,text,text,timestamptz,uuid,numeric) to authenticated;

-- Existing Private Vault rows remain ciphertext; this migration never decrypts them.

do $$ begin
  if not exists (select 1 from pg_constraint where conname='cloudin_backups_status_check' and conrelid='public.cloudin_backups'::regclass) then
    alter table public.cloudin_backups add constraint cloudin_backups_status_check check(status in ('ready','partial','failed'));
  end if;
end $$;
