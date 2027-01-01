-- Límite de gasto al mes de cada categoría.
create table public.money_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category text not null check (category <> ''),
  amount numeric(10, 2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, category)
);

create trigger money_budgets_updated before update on public.money_budgets
  for each row execute function public.set_updated_at();

-- Sin sesión no hay acceso; con sesión, solo a las filas propias.
revoke all on public.money_budgets from anon, authenticated;
grant select, insert, update, delete on public.money_budgets to authenticated;

alter table public.money_budgets enable row level security;

create policy "Solo filas propias" on public.money_budgets for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
