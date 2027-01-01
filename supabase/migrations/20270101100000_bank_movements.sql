-- Movimientos leídos del banco. linked_to indica con qué se ha unido cada uno: un movimiento de la
-- app, un pago («payment:…») o «ignored»; sin valor, queda por revisar.
create table public.money_bank_movements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  reference text not null check (reference <> ''),
  bank text not null check (bank <> ''),
  type text not null check (type in ('expense', 'income')),
  amount numeric(10, 2) not null check (amount > 0),
  concept text not null check (concept <> ''),
  date date not null,
  linked_to text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, reference)
);

create index money_bank_movements_user_idx
  on public.money_bank_movements (user_id, created_at desc);

create trigger money_bank_movements_updated before update on public.money_bank_movements
  for each row execute function public.set_updated_at();

-- Sin sesión no hay acceso; con sesión, solo a las filas propias.
revoke all on public.money_bank_movements from anon, authenticated;
grant select, insert, update, delete on public.money_bank_movements to authenticated;

alter table public.money_bank_movements enable row level security;

create policy "Solo filas propias" on public.money_bank_movements for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
