-- Tarjeta sanitaria (SIP) y gestor de contraseñas.

create table public.documents_health_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  number text not null check (number <> ''),
  cipsns text,
  cite text,
  social_security_number text,
  issued text,
  expiry_date date,
  doctor text,
  nurse text,
  health_center text,
  appointment_phone text,
  emergency_phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Las contraseñas llegan ya cifradas desde la app: aquí nunca hay nada legible.
-- No tienen equivalente en la base local, porque se abren con la contraseña de la cuenta.

-- Clave que cifra las contraseñas, cifrada a su vez con la contraseña de la cuenta. Una por usuario.
create table public.vault_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  salt text not null,
  iterations integer not null check (iterations >= 600000),
  wrapped_key text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.vault_entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data text not null check (data <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index documents_health_cards_user_idx on public.documents_health_cards (user_id, created_at desc);
create index vault_entries_user_idx on public.vault_entries (user_id, created_at desc);

create trigger documents_health_cards_updated before update on public.documents_health_cards
  for each row execute function public.set_updated_at();
create trigger vault_keys_updated before update on public.vault_keys
  for each row execute function public.set_updated_at();
create trigger vault_entries_updated before update on public.vault_entries
  for each row execute function public.set_updated_at();

-- Sin sesión no hay acceso; con sesión, solo a las filas propias.
revoke all on public.documents_health_cards, public.vault_keys, public.vault_entries
  from anon, authenticated;
grant select, insert, update, delete on public.documents_health_cards, public.vault_entries
  to authenticated;
-- La clave no se puede borrar: sin ella, las contraseñas serían irrecuperables.
grant select, insert, update on public.vault_keys to authenticated;

alter table public.documents_health_cards enable row level security;
alter table public.vault_keys enable row level security;
alter table public.vault_entries enable row level security;

create policy "Solo filas propias" on public.documents_health_cards for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "Solo filas propias" on public.vault_keys for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "Solo filas propias" on public.vault_entries for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
