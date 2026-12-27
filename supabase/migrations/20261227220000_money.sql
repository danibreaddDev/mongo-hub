-- Módulo monetario: ingresos, gastos y suscripciones. El próximo cobro se calcula, no se guarda.

create table public.money_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null check (type in ('expense', 'income')),
  amount numeric(10, 2) not null check (amount > 0),
  concept text not null check (concept <> ''),
  date date not null,
  category text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.money_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (name <> ''),
  amount numeric(10, 2) not null check (amount > 0),
  cycle text not null check (cycle in ('weekly', 'monthly', 'quarterly', 'biannual', 'yearly')),
  billing_date date not null,
  account text not null check (account in ('revolut', 'bank', 'paypal', 'other')),
  reminder_days integer not null check (reminder_days between 0 and 30),
  status text not null check (status in ('active', 'cancelled')),
  ready_for date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index money_transactions_user_idx on public.money_transactions (user_id, created_at desc);
create index money_subscriptions_user_idx on public.money_subscriptions (user_id, created_at desc);

create trigger money_transactions_updated before update on public.money_transactions
  for each row execute function public.set_updated_at();
create trigger money_subscriptions_updated before update on public.money_subscriptions
  for each row execute function public.set_updated_at();

-- Sin sesión no hay acceso; con sesión, solo a las filas propias.
revoke all on public.money_transactions, public.money_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.money_transactions, public.money_subscriptions
  to authenticated;

alter table public.money_transactions enable row level security;
alter table public.money_subscriptions enable row level security;

create policy "Solo filas propias" on public.money_transactions for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "Solo filas propias" on public.money_subscriptions for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
