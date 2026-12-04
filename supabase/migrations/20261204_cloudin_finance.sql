-- Cloud-in Finance module. Safe to run once; tables are owner-scoped with RLS.
create table if not exists public.finance_wallets (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null, wallet_type text not null default 'cash' check (wallet_type in ('cash','bank','ewallet','other')),
  opening_balance numeric(18,2) not null default 0, current_balance numeric(18,2) not null default 0,
  color text not null default 'blue', icon text not null default 'wallet', is_default boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.finance_transactions (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
  wallet_id uuid references public.finance_wallets(id) on delete set null,
  transfer_wallet_id uuid references public.finance_wallets(id) on delete set null,
  type text not null check (type in ('income','expense','transfer','adjustment')),
  amount numeric(18,2) not null check (amount > 0), category text not null default 'Lainnya', title text not null,
  note text, transaction_at timestamptz not null default now(), created_at timestamptz not null default now()
);
create table if not exists public.finance_budgets (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
  category text not null, amount numeric(18,2) not null check (amount > 0), period text not null default 'monthly' check (period in ('weekly','monthly')),
  starts_on date not null default date_trunc('month', current_date)::date, created_at timestamptz not null default now(), unique(owner_id, category, period, starts_on)
);
create table if not exists public.finance_goals (
  id uuid primary key default gen_random_uuid(), owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null, target_amount numeric(18,2) not null check (target_amount > 0), saved_amount numeric(18,2) not null default 0 check (saved_amount >= 0), target_date date, created_at timestamptz not null default now()
);
create index if not exists finance_transactions_owner_date_idx on public.finance_transactions(owner_id, transaction_at desc);
create index if not exists finance_transactions_owner_category_idx on public.finance_transactions(owner_id, category);
create index if not exists finance_wallets_owner_idx on public.finance_wallets(owner_id);
create index if not exists finance_budgets_owner_idx on public.finance_budgets(owner_id);
create index if not exists finance_goals_owner_idx on public.finance_goals(owner_id);

do $$ declare t text; begin
  foreach t in array array['finance_wallets','finance_transactions','finance_budgets','finance_goals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select_own', t);
    execute format('create policy %I on public.%I for select to authenticated using (owner_id = auth.uid())', t || '_select_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert_own', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (owner_id = auth.uid())', t || '_insert_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_update_own', t);
    execute format('create policy %I on public.%I for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid())', t || '_update_own', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete_own', t);
    execute format('create policy %I on public.%I for delete to authenticated using (owner_id = auth.uid())', t || '_delete_own', t);
  end loop;
end $$;


-- Atomic transaction + wallet balance update. SECURITY INVOKER keeps owner RLS active.
create or replace function public.finance_apply_transaction(
  p_wallet_id uuid, p_type text, p_amount numeric, p_category text, p_title text,
  p_note text default null, p_transaction_at timestamptz default now(),
  p_transfer_wallet_id uuid default null, p_adjusted_balance numeric default null
) returns uuid
language plpgsql security invoker set search_path = public as $$
declare v_owner uuid := auth.uid(); v_id uuid; v_source numeric; v_dest numeric;
begin
  if v_owner is null then raise exception 'Authentication required'; end if;
  if p_type not in ('income','expense','transfer','adjustment') then raise exception 'Invalid transaction type'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Amount must be positive'; end if;
  perform 1 from public.finance_wallets where id=p_wallet_id and owner_id=v_owner for update;
  if not found then raise exception 'Wallet not found'; end if;
  if p_type='income' then
    update public.finance_wallets set current_balance=current_balance+p_amount,updated_at=now() where id=p_wallet_id and owner_id=v_owner;
  elsif p_type='expense' then
    update public.finance_wallets set current_balance=current_balance-p_amount,updated_at=now() where id=p_wallet_id and owner_id=v_owner;
  elsif p_type='adjustment' then
    if p_adjusted_balance is null or p_adjusted_balance < 0 then raise exception 'Invalid adjusted balance'; end if;
    update public.finance_wallets set current_balance=p_adjusted_balance,updated_at=now() where id=p_wallet_id and owner_id=v_owner;
  elsif p_type='transfer' then
    if p_transfer_wallet_id is null or p_transfer_wallet_id=p_wallet_id then raise exception 'Invalid transfer destination'; end if;
    select current_balance into v_source from public.finance_wallets where id=p_wallet_id and owner_id=v_owner for update;
    if v_source < p_amount then raise exception 'Insufficient wallet balance'; end if;
    perform 1 from public.finance_wallets where id=p_transfer_wallet_id and owner_id=v_owner for update;
    if not found then raise exception 'Destination wallet not found'; end if;
    update public.finance_wallets set current_balance=current_balance-p_amount,updated_at=now() where id=p_wallet_id and owner_id=v_owner;
    update public.finance_wallets set current_balance=current_balance+p_amount,updated_at=now() where id=p_transfer_wallet_id and owner_id=v_owner;
  end if;
  insert into public.finance_transactions(owner_id,wallet_id,transfer_wallet_id,type,amount,category,title,note,transaction_at)
  values(v_owner,p_wallet_id,p_transfer_wallet_id,p_type,p_amount,coalesce(p_category,'Lainnya'),coalesce(p_title,'Transaksi'),p_note,coalesce(p_transaction_at,now())) returning id into v_id;
  return v_id;
end $$;
revoke all on function public.finance_apply_transaction(uuid,text,numeric,text,text,text,timestamptz,uuid,numeric) from public;
grant execute on function public.finance_apply_transaction(uuid,text,numeric,text,text,text,timestamptz,uuid,numeric) to authenticated;
