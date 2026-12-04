-- Cloud-in Finance v2: categories, category icon storage and safe transaction reversal.
-- Run once on the existing project. Does not drop finance data.

create table if not exists public.finance_categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('income','expense')),
  icon text not null default 'wallet',
  color text not null default 'blue',
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_id, name, kind)
);

alter table public.finance_transactions
  add column if not exists previous_balance numeric(18,2),
  add column if not exists adjusted_balance numeric(18,2);

create index if not exists finance_categories_owner_kind_idx
  on public.finance_categories(owner_id, kind, name);

alter table public.finance_categories enable row level security;
drop policy if exists finance_categories_select_own on public.finance_categories;
create policy finance_categories_select_own on public.finance_categories
  for select to authenticated using (owner_id = auth.uid());
drop policy if exists finance_categories_insert_own on public.finance_categories;
create policy finance_categories_insert_own on public.finance_categories
  for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists finance_categories_update_own on public.finance_categories;
create policy finance_categories_update_own on public.finance_categories
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists finance_categories_delete_own on public.finance_categories;
create policy finance_categories_delete_own on public.finance_categories
  for delete to authenticated using (owner_id = auth.uid() and is_system = false);

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('finance-category-icons', 'finance-category-icons', false, 2097152, array['image/png','image/jpeg','image/webp','image/svg+xml'])
on conflict (id) do update set public = false, file_size_limit = 2097152,
  allowed_mime_types = array['image/png','image/jpeg','image/webp','image/svg+xml'];

drop policy if exists finance_category_icons_select_own on storage.objects;
create policy finance_category_icons_select_own on storage.objects
  for select to authenticated using (bucket_id = 'finance-category-icons' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists finance_category_icons_insert_own on storage.objects;
create policy finance_category_icons_insert_own on storage.objects
  for insert to authenticated with check (bucket_id = 'finance-category-icons' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists finance_category_icons_update_own on storage.objects;
create policy finance_category_icons_update_own on storage.objects
  for update to authenticated using (bucket_id = 'finance-category-icons' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'finance-category-icons' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists finance_category_icons_delete_own on storage.objects;
create policy finance_category_icons_delete_own on storage.objects
  for delete to authenticated using (bucket_id = 'finance-category-icons' and (storage.foldername(name))[1] = auth.uid()::text);

-- Replace transaction RPC so adjustments remember the delta context for safe reversal.
create or replace function public.finance_apply_transaction(
  p_wallet_id uuid, p_type text, p_amount numeric, p_category text, p_title text,
  p_note text default null, p_transaction_at timestamptz default now(),
  p_transfer_wallet_id uuid default null, p_adjusted_balance numeric default null
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  v_owner uuid := auth.uid();
  v_id uuid;
  v_source numeric;
  v_previous_balance numeric;
begin
  if v_owner is null then raise exception 'Authentication required'; end if;
  if p_type not in ('income','expense','transfer','adjustment') then raise exception 'Invalid transaction type'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Amount must be positive'; end if;
  select current_balance into v_previous_balance
    from public.finance_wallets where id = p_wallet_id and owner_id = v_owner for update;
  if not found then raise exception 'Wallet not found'; end if;

  if p_type = 'income' then
    update public.finance_wallets set current_balance = current_balance + p_amount, updated_at = now()
      where id = p_wallet_id and owner_id = v_owner;
  elsif p_type = 'expense' then
    update public.finance_wallets set current_balance = current_balance - p_amount, updated_at = now()
      where id = p_wallet_id and owner_id = v_owner;
  elsif p_type = 'adjustment' then
    if p_adjusted_balance is null or p_adjusted_balance < 0 then raise exception 'Invalid adjusted balance'; end if;
    update public.finance_wallets set current_balance = p_adjusted_balance, updated_at = now()
      where id = p_wallet_id and owner_id = v_owner;
  elsif p_type = 'transfer' then
    if p_transfer_wallet_id is null or p_transfer_wallet_id = p_wallet_id then raise exception 'Invalid transfer destination'; end if;
    if v_previous_balance < p_amount then raise exception 'Insufficient wallet balance'; end if;
    perform 1 from public.finance_wallets where id = p_transfer_wallet_id and owner_id = v_owner for update;
    if not found then raise exception 'Destination wallet not found'; end if;
    update public.finance_wallets set current_balance = current_balance - p_amount, updated_at = now()
      where id = p_wallet_id and owner_id = v_owner;
    update public.finance_wallets set current_balance = current_balance + p_amount, updated_at = now()
      where id = p_transfer_wallet_id and owner_id = v_owner;
  end if;

  insert into public.finance_transactions(
    owner_id, wallet_id, transfer_wallet_id, type, amount, category, title, note,
    transaction_at, previous_balance, adjusted_balance
  ) values (
    v_owner, p_wallet_id, p_transfer_wallet_id, p_type, p_amount,
    coalesce(p_category,'Lainnya'), coalesce(p_title,'Transaksi'), p_note,
    coalesce(p_transaction_at,now()),
    case when p_type = 'adjustment' then v_previous_balance else null end,
    case when p_type = 'adjustment' then p_adjusted_balance else null end
  ) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.finance_apply_transaction(uuid,text,numeric,text,text,text,timestamptz,uuid,numeric) from public;
grant execute on function public.finance_apply_transaction(uuid,text,numeric,text,text,text,timestamptz,uuid,numeric) to authenticated;

-- Delete a ledger row and reverse its wallet effect atomically. Older adjustments without
-- previous_balance are deliberately blocked instead of silently corrupting the balance.
create or replace function public.finance_delete_transaction(p_transaction_id uuid)
returns void
language plpgsql security invoker set search_path = public as $$
declare
  v_owner uuid := auth.uid();
  v_tx public.finance_transactions%rowtype;
  v_wallet_balance numeric;
  v_dest_balance numeric;
begin
  if v_owner is null then raise exception 'Authentication required'; end if;
  select * into v_tx from public.finance_transactions
    where id = p_transaction_id and owner_id = v_owner for update;
  if not found then raise exception 'Transaction not found'; end if;

  if v_tx.type = 'income' and v_tx.wallet_id is not null then
    select current_balance into v_wallet_balance from public.finance_wallets
      where id = v_tx.wallet_id and owner_id = v_owner for update;
    if not found then raise exception 'Wallet for this transaction no longer exists'; end if;
    if v_wallet_balance < v_tx.amount then raise exception 'Transaction cannot be reversed because the wallet balance is already lower than the incoming amount'; end if;
    update public.finance_wallets set current_balance = current_balance - v_tx.amount, updated_at = now()
      where id = v_tx.wallet_id and owner_id = v_owner;
  elsif v_tx.type = 'expense' and v_tx.wallet_id is not null then
    update public.finance_wallets set current_balance = current_balance + v_tx.amount, updated_at = now()
      where id = v_tx.wallet_id and owner_id = v_owner;
  elsif v_tx.type = 'transfer' then
    if v_tx.wallet_id is null or v_tx.transfer_wallet_id is null then raise exception 'Transfer wallet is missing'; end if;
    select current_balance into v_dest_balance from public.finance_wallets
      where id = v_tx.transfer_wallet_id and owner_id = v_owner for update;
    if not found or v_dest_balance < v_tx.amount then raise exception 'Transfer cannot be reversed because the destination wallet no longer has enough balance'; end if;
    perform 1 from public.finance_wallets where id = v_tx.wallet_id and owner_id = v_owner for update;
    if not found then raise exception 'Source wallet no longer exists'; end if;
    update public.finance_wallets set current_balance = current_balance + v_tx.amount, updated_at = now()
      where id = v_tx.wallet_id and owner_id = v_owner;
    update public.finance_wallets set current_balance = current_balance - v_tx.amount, updated_at = now()
      where id = v_tx.transfer_wallet_id and owner_id = v_owner;
  elsif v_tx.type = 'adjustment' then
    if v_tx.previous_balance is null or v_tx.adjusted_balance is null or v_tx.wallet_id is null then
      raise exception 'This older adjustment has no reversal history. Update its balance manually instead.';
    end if;
    update public.finance_wallets
      set current_balance = current_balance - (v_tx.adjusted_balance - v_tx.previous_balance), updated_at = now()
      where id = v_tx.wallet_id and owner_id = v_owner;
    if not found then raise exception 'Wallet for this adjustment no longer exists'; end if;
  end if;

  delete from public.finance_transactions where id = p_transaction_id and owner_id = v_owner;
end $$;
revoke all on function public.finance_delete_transaction(uuid) from public;
grant execute on function public.finance_delete_transaction(uuid) to authenticated;
