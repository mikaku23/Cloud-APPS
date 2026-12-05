-- Cloud-in v2.0.0 additive migration. Safe for existing v1.11 databases.
-- Does not drop or truncate user tables.
create extension if not exists pgcrypto;

-- Note snapshots: trigger stores the previous revision when content changes.
create table if not exists public.note_versions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  note_id uuid not null references public.notes(id) on delete cascade,
  title text not null default '', body_html text not null default '',
  is_draft boolean not null default true, tags text[] not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists note_versions_note_created_idx on public.note_versions(owner_id,note_id,created_at desc);
alter table public.note_versions enable row level security;
grant select,insert,delete on public.note_versions to authenticated;
drop policy if exists cloudin_note_versions_select_own on public.note_versions;
create policy cloudin_note_versions_select_own on public.note_versions for select to authenticated using(owner_id=auth.uid());
drop policy if exists cloudin_note_versions_insert_own on public.note_versions;
create policy cloudin_note_versions_insert_own on public.note_versions for insert to authenticated with check(owner_id=auth.uid() and exists(select 1 from public.notes n where n.id=note_id and n.owner_id=auth.uid()));
drop policy if exists cloudin_note_versions_delete_own on public.note_versions;
create policy cloudin_note_versions_delete_own on public.note_versions for delete to authenticated using(owner_id=auth.uid());
create or replace function public.cloudin_capture_note_version_v20() returns trigger language plpgsql security invoker set search_path=public as $$
begin
  if old.title is distinct from new.title or old.body_html is distinct from new.body_html or old.is_draft is distinct from new.is_draft or old.tags is distinct from new.tags then
    insert into public.note_versions(owner_id,note_id,title,body_html,is_draft,tags,created_at)
    values(old.owner_id,old.id,old.title,old.body_html,old.is_draft,coalesce(old.tags,'{}'),now());
  end if;
  return new;
end $$;
drop trigger if exists cloudin_note_version_capture_v20 on public.notes;
create trigger cloudin_note_version_capture_v20 before update on public.notes for each row execute function public.cloudin_capture_note_version_v20();

-- Append-only activity history. RLS allows owner read and insert only.
create table if not exists public.cloudin_activity_logs (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
  action text not null, entity_type text, entity_id text, summary text not null default '', metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists cloudin_activity_logs_owner_created_idx on public.cloudin_activity_logs(owner_id,created_at desc);
alter table public.cloudin_activity_logs enable row level security;
grant select,insert on public.cloudin_activity_logs to authenticated;
drop policy if exists cloudin_activity_select_own on public.cloudin_activity_logs;
create policy cloudin_activity_select_own on public.cloudin_activity_logs for select to authenticated using(owner_id=auth.uid());
drop policy if exists cloudin_activity_insert_own on public.cloudin_activity_logs;
create policy cloudin_activity_insert_own on public.cloudin_activity_logs for insert to authenticated with check(owner_id=auth.uid());

-- Registered browser installations. This is device history, not a remote session control list.
create table if not exists public.cloudin_devices (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
  device_id text not null, device_name text not null default 'Browser', user_agent text not null default '',
  last_seen_at timestamptz not null default now(), created_at timestamptz not null default now(),
  unique(owner_id,device_id)
);
create index if not exists cloudin_devices_owner_seen_idx on public.cloudin_devices(owner_id,last_seen_at desc);
alter table public.cloudin_devices enable row level security;
grant select,insert,update,delete on public.cloudin_devices to authenticated;
drop policy if exists cloudin_devices_select_own on public.cloudin_devices;
create policy cloudin_devices_select_own on public.cloudin_devices for select to authenticated using(owner_id=auth.uid());
drop policy if exists cloudin_devices_insert_own on public.cloudin_devices;
create policy cloudin_devices_insert_own on public.cloudin_devices for insert to authenticated with check(owner_id=auth.uid());
drop policy if exists cloudin_devices_update_own on public.cloudin_devices;
create policy cloudin_devices_update_own on public.cloudin_devices for update to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
drop policy if exists cloudin_devices_delete_own on public.cloudin_devices;
create policy cloudin_devices_delete_own on public.cloudin_devices for delete to authenticated using(owner_id=auth.uid());

-- Backup catalogue (file payload stays in a private Storage bucket).
create table if not exists public.cloudin_backups (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
  object_path text not null unique, size_bytes bigint not null default 0 check(size_bytes>=0),
  record_count integer not null default 0, created_at timestamptz not null default now()
);
create index if not exists cloudin_backups_owner_created_idx on public.cloudin_backups(owner_id,created_at desc);
alter table public.cloudin_backups enable row level security;
grant select,insert,delete on public.cloudin_backups to authenticated;
drop policy if exists cloudin_backups_select_own on public.cloudin_backups;
create policy cloudin_backups_select_own on public.cloudin_backups for select to authenticated using(owner_id=auth.uid());
drop policy if exists cloudin_backups_insert_own on public.cloudin_backups;
create policy cloudin_backups_insert_own on public.cloudin_backups for insert to authenticated with check(owner_id=auth.uid() and object_path like auth.uid()::text||'/%');
drop policy if exists cloudin_backups_delete_own on public.cloudin_backups;
create policy cloudin_backups_delete_own on public.cloudin_backups for delete to authenticated using(owner_id=auth.uid());
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('cloud-backups','cloud-backups',false,1073741824,array['application/zip','application/octet-stream'])
on conflict(id) do update set public=false,file_size_limit=1073741824,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists cloudin_backup_objects_select_own on storage.objects;
create policy cloudin_backup_objects_select_own on storage.objects for select to authenticated using(bucket_id='cloud-backups' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists cloudin_backup_objects_insert_own on storage.objects;
create policy cloudin_backup_objects_insert_own on storage.objects for insert to authenticated with check(bucket_id='cloud-backups' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists cloudin_backup_objects_update_own on storage.objects;
create policy cloudin_backup_objects_update_own on storage.objects for update to authenticated using(bucket_id='cloud-backups' and (storage.foldername(name))[1]=auth.uid()::text) with check(bucket_id='cloud-backups' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists cloudin_backup_objects_delete_own on storage.objects;
create policy cloudin_backup_objects_delete_own on storage.objects for delete to authenticated using(bucket_id='cloud-backups' and (storage.foldername(name))[1]=auth.uid()::text);

-- Finance extensions.
create table if not exists public.finance_recurring_rules (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null, type text not null check(type in ('income','expense')), amount numeric(18,2) not null check(amount>0),
  category text not null default 'Lainnya', wallet_id uuid not null references public.finance_wallets(id) on delete cascade,
  frequency text not null check(frequency in ('weekly','monthly','yearly')), next_run_on date not null,
  last_run_on date, is_active boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.finance_liabilities (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check(kind in ('debt','receivable')), title text not null, person text,
  total_amount numeric(18,2) not null check(total_amount>0), paid_amount numeric(18,2) not null default 0 check(paid_amount>=0 and paid_amount<=total_amount),
  due_date date, note text, status text not null default 'open' check(status in ('open','paid')), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.finance_recurring_runs (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
  rule_id uuid not null references public.finance_recurring_rules(id) on delete cascade,
  occurrence_date date not null, transaction_id uuid references public.finance_transactions(id) on delete set null,
  created_at timestamptz not null default now(), unique(rule_id,occurrence_date)
);
alter table public.finance_goals add column if not exists goal_type text not null default 'savings';
-- Preserve the intended day-of-month when monthly schedules pass through short months.
alter table public.finance_recurring_rules add column if not exists anchor_day smallint;
update public.finance_recurring_rules set anchor_day=extract(day from next_run_on)::smallint where anchor_day is null;
alter table public.finance_recurring_rules alter column anchor_day set default 1;
alter table public.finance_recurring_rules alter column anchor_day set not null;
do $$ begin
  if not exists(select 1 from pg_constraint where conname='finance_recurring_rules_anchor_day_check' and conrelid='public.finance_recurring_rules'::regclass) then
    alter table public.finance_recurring_rules add constraint finance_recurring_rules_anchor_day_check check(anchor_day between 1 and 31);
  end if;
end $$;
create index if not exists finance_recurring_owner_date_idx on public.finance_recurring_rules(owner_id,next_run_on);
create index if not exists finance_liabilities_owner_due_idx on public.finance_liabilities(owner_id,due_date);
do $$ declare t text; begin foreach t in array array['finance_recurring_rules','finance_liabilities','finance_recurring_runs'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('grant select,insert,update,delete on public.%I to authenticated',t);
 execute format('drop policy if exists %I on public.%I',t||'_select_own',t);
 execute format('create policy %I on public.%I for select to authenticated using(owner_id=auth.uid())',t||'_select_own',t);
 execute format('drop policy if exists %I on public.%I',t||'_insert_own',t);
 execute format('create policy %I on public.%I for insert to authenticated with check(owner_id=auth.uid())',t||'_insert_own',t);
 execute format('drop policy if exists %I on public.%I',t||'_update_own',t);
 execute format('create policy %I on public.%I for update to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid())',t||'_update_own',t);
 execute format('drop policy if exists %I on public.%I',t||'_delete_own',t);
 execute format('create policy %I on public.%I for delete to authenticated using(owner_id=auth.uid())',t||'_delete_own',t);
 end loop; end $$;

-- Exactly-once recurring transaction execution. User must explicitly press "Catat sekarang".
create or replace function public.finance_run_recurring(p_rule_id uuid) returns uuid
language plpgsql security invoker set search_path=public as $$
declare v_owner uuid:=auth.uid(); v_rule public.finance_recurring_rules%rowtype; v_tx uuid; v_next date;
begin
 if v_owner is null then raise exception 'Authentication required'; end if;
 select * into v_rule from public.finance_recurring_rules where id=p_rule_id and owner_id=v_owner for update;
 if not found then raise exception 'Recurring rule not found'; end if;
 if not v_rule.is_active then raise exception 'Recurring rule is inactive'; end if;
 if v_rule.next_run_on>current_date then raise exception 'This recurring item is not due yet'; end if;
 if exists(select 1 from public.finance_recurring_runs where rule_id=v_rule.id and occurrence_date=v_rule.next_run_on) then raise exception 'This occurrence has already been recorded'; end if;
 perform 1 from public.finance_wallets where id=v_rule.wallet_id and owner_id=v_owner for update;
 if not found then raise exception 'Wallet not found'; end if;
 if v_rule.type='income' then update public.finance_wallets set current_balance=current_balance+v_rule.amount,updated_at=now() where id=v_rule.wallet_id and owner_id=v_owner;
 else update public.finance_wallets set current_balance=current_balance-v_rule.amount,updated_at=now() where id=v_rule.wallet_id and owner_id=v_owner; end if;
 insert into public.finance_transactions(owner_id,wallet_id,type,amount,category,title,note,transaction_at)
 values(v_owner,v_rule.wallet_id,v_rule.type,v_rule.amount,v_rule.category,v_rule.title,'Transaksi berulang',v_rule.next_run_on::timestamptz) returning id into v_tx;
 insert into public.finance_recurring_runs(owner_id,rule_id,occurrence_date,transaction_id) values(v_owner,v_rule.id,v_rule.next_run_on,v_tx);
 v_next:=case
   when v_rule.frequency='weekly' then (v_rule.next_run_on+7)::date
   when v_rule.frequency='monthly' then (date_trunc('month',v_rule.next_run_on::timestamp)+interval '1 month' + (least(v_rule.anchor_day, extract(day from (date_trunc('month',v_rule.next_run_on::timestamp)+interval '2 months - 1 day'))::int)-1)*interval '1 day')::date
   else make_date(
     extract(year from v_rule.next_run_on)::int+1,
     extract(month from v_rule.next_run_on)::int,
     least(v_rule.anchor_day,extract(day from (make_date(extract(year from v_rule.next_run_on)::int+1,extract(month from v_rule.next_run_on)::int,1)+interval '1 month'-interval '1 day'))::int)
   )
  end;
 update public.finance_recurring_rules set last_run_on=v_rule.next_run_on,next_run_on=v_next,updated_at=now() where id=v_rule.id and owner_id=v_owner;
 return v_tx;
end $$;
revoke all on function public.finance_run_recurring(uuid) from public;
grant execute on function public.finance_run_recurring(uuid) to authenticated;

-- MFA TOTP is handled through Supabase Auth; no plaintext MFA secrets are stored in these tables.
select 'Cloud-in v2.0 migration ready' as status;


-- Record a debt/receivable payment and update both the liability and wallet ledger atomically.
create or replace function public.finance_pay_liability(
  p_liability_id uuid, p_wallet_id uuid, p_amount numeric, p_transaction_at timestamptz default now()
) returns uuid
language plpgsql security invoker set search_path=public as $$
declare
  v_owner uuid:=auth.uid(); v_item public.finance_liabilities%rowtype; v_balance numeric; v_type text; v_tx uuid; v_next_paid numeric;
begin
  if v_owner is null then raise exception 'Authentication required'; end if;
  if p_amount is null or p_amount<=0 then raise exception 'Nominal pembayaran harus lebih dari nol'; end if;
  select * into v_item from public.finance_liabilities where id=p_liability_id and owner_id=v_owner for update;
  if not found then raise exception 'Hutang/piutang tidak ditemukan'; end if;
  v_next_paid:=v_item.paid_amount+p_amount;
  if v_next_paid>v_item.total_amount then raise exception 'Nominal melebihi sisa hutang/piutang'; end if;
  select current_balance into v_balance from public.finance_wallets where id=p_wallet_id and owner_id=v_owner for update;
  if not found then raise exception 'Dompet tidak ditemukan'; end if;
  v_type:=case when v_item.kind='debt' then 'expense' else 'income' end;
  if v_type='expense' and v_balance<p_amount then raise exception 'Saldo dompet tidak mencukupi'; end if;
  v_tx:=public.finance_apply_transaction(
    p_wallet_id,v_type,p_amount,'Hutang & Piutang',
    case when v_item.kind='debt' then 'Pembayaran hutang: '||v_item.title else 'Penerimaan piutang: '||v_item.title end,
    coalesce(v_item.note,''),coalesce(p_transaction_at,now()),null,null
  );
  update public.finance_liabilities set paid_amount=v_next_paid,status=case when v_next_paid>=total_amount then 'paid' else 'open' end,updated_at=now()
  where id=p_liability_id and owner_id=v_owner;
  return v_tx;
end $$;
revoke all on function public.finance_pay_liability(uuid,uuid,numeric,timestamptz) from public;
grant execute on function public.finance_pay_liability(uuid,uuid,numeric,timestamptz) to authenticated;
