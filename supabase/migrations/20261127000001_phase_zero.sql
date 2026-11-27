begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (btrim(title) <> ''),
  task_date date not null,
  original_date date not null,
  priority_slot smallint check (priority_slot between 1 and 3),
  is_priority boolean generated always as (priority_slot is not null) stored,
  status text not null default 'open' check (status in ('open', 'done', 'dropped')),
  completed_at timestamptz,
  unique (user_id, task_date, priority_slot),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.monthly_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  title text not null check (btrim(title) <> ''),
  is_done boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  keywords text[] not null default '{}',
  unique (user_id, name),
  unique (user_id, id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (btrim(title) <> ''),
  amount_paise bigint not null check (amount_paise >= 0),
  spent_on date not null,
  category_id uuid,
  worth_tag text check (worth_tag in ('needed', 'worth_it', 'regret')),
  note text,
  source text not null default 'manual' check (source in ('manual', 'tenant')),
  external_id text,
  tenant_flat_id uuid,
  tenant_member_id uuid,
  removed_at timestamptz,
  unique (user_id, source, external_id),
  foreign key (user_id, category_id) references public.categories(user_id, id)
    on delete set null (category_id),
  check (
    (source = 'manual' and external_id is null and tenant_flat_id is null
      and tenant_member_id is null and removed_at is null)
    or (source = 'tenant' and external_id is not null and btrim(external_id) <> ''
      and tenant_flat_id is not null and tenant_member_id is not null)
  ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  limit_paise bigint not null check (limit_paise >= 0),
  unique (user_id, month),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.weekly_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  week_start date not null,
  next_change text,
  unique (user_id, week_start),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.sync_state (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tenant_account_id uuid,
  tenant_flat_id uuid,
  tenant_member_id uuid,
  last_success_at timestamptz,
  last_error text,
  unique (user_id),
  check (num_nonnulls(tenant_account_id, tenant_flat_id, tenant_member_id) in (0, 3)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table private.tenant_credentials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  encrypted_token text not null check (btrim(encrypted_token) <> ''),
  unique (user_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := statement_timestamp();
  return new;
end
$$;

create function private.task_original_date() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.original_date := new.task_date;
  elsif new.original_date is distinct from old.original_date then
    raise exception 'Original task date is immutable' using errcode = '23514';
  end if;
  return new;
end
$$;

create trigger task_original_date before insert or update on public.tasks
for each row execute function private.task_original_date();

-- Browser roles may annotate an imported expense. Only the server owns its facts.
create function private.protect_imported_expense() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user = 'authenticated' and old.source = 'tenant' and
    (new.title, new.amount_paise, new.spent_on) is distinct from
    (old.title, old.amount_paise, old.spent_on) then
    raise exception 'Imported facts are read-only' using errcode = '42501';
  end if;
  return new;
end
$$;

create trigger protect_imported_expense before update on public.expenses
for each row execute function private.protect_imported_expense();

revoke all on all functions in schema private from public, anon, authenticated;

do $$
declare
  rel regclass;
begin
  foreach rel in array array[
    'public.tasks'::regclass, 'public.monthly_goals'::regclass,
    'public.categories'::regclass, 'public.expenses'::regclass,
    'public.budgets'::regclass, 'public.weekly_reviews'::regclass,
    'public.sync_state'::regclass, 'private.tenant_credentials'::regclass
  ] loop
    execute format('alter table %s enable row level security', rel);
    execute format('revoke all on %s from public, anon, authenticated', rel);
    execute format('grant select, insert, update, delete on %s to service_role', rel);
    execute format('create trigger touch_updated_at before update on %s
      for each row execute function private.touch_updated_at()', rel);
  end loop;
end
$$;

create policy owner_only on public.tasks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, delete on public.tasks to authenticated;
grant insert (title, task_date, priority_slot, status, completed_at, user_id), update (title, task_date, priority_slot, status, completed_at)
  on public.tasks to authenticated;

create policy owner_only on public.monthly_goals for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, delete on public.monthly_goals to authenticated;
grant insert (month, title, is_done, user_id), update (month, title, is_done)
  on public.monthly_goals to authenticated;

create policy owner_only on public.categories for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, delete on public.categories to authenticated;
grant insert (name, keywords, user_id), update (name, keywords)
  on public.categories to authenticated;

create policy owner_only on public.budgets for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, delete on public.budgets to authenticated;
grant insert (month, limit_paise, user_id), update (month, limit_paise)
  on public.budgets to authenticated;

create policy owner_only on public.weekly_reviews for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, delete on public.weekly_reviews to authenticated;
grant insert (week_start, next_change, user_id), update (week_start, next_change)
  on public.weekly_reviews to authenticated;

create policy owner_read on public.expenses for select to authenticated
  using (user_id = (select auth.uid()));
create policy owner_add_manual on public.expenses for insert to authenticated
  with check (user_id = (select auth.uid()) and source = 'manual');
create policy owner_edit on public.expenses for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy owner_delete_manual on public.expenses for delete to authenticated
  using (user_id = (select auth.uid()) and source = 'manual');
grant select, delete on public.expenses to authenticated;
grant insert (title, amount_paise, spent_on, category_id, worth_tag, note, user_id, source),
  update (title, amount_paise, spent_on, category_id, worth_tag, note)
  on public.expenses to authenticated;

create policy owner_read on public.sync_state for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.sync_state to authenticated;
-- private.tenant_credentials intentionally has zero policies and zero browser grants.

commit;
