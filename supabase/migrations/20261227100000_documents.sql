-- Módulo de documentación: DNI, vehículos y otros datos personales.
-- Los archivos (DNI escaneado, currículum…) no se suben: están en la carpeta del proyecto.

create table public.documents_identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  number text not null check (number <> ''),
  first_name text not null check (first_name <> ''),
  last_name text not null check (last_name <> ''),
  birth_date date,
  birth_place text,
  sex text,
  nationality text,
  parents text,
  address text,
  support_number text,
  issue_date date,
  expiry_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.documents_vehicles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (name <> ''),
  type text not null check (type in ('car', 'motorbike', 'van', 'other')),
  plate text not null check (plate <> ''),
  vin text,
  registration_date date,
  inspection_date date,
  insurer text,
  policy_number text,
  insurance_expiry date,
  assistance_phone text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.documents_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (name <> ''),
  value text not null check (value <> ''),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index documents_identities_user_idx on public.documents_identities (user_id, created_at desc);
create index documents_vehicles_user_idx on public.documents_vehicles (user_id, created_at desc);
create index documents_records_user_idx on public.documents_records (user_id, created_at desc);

create trigger documents_identities_updated before update on public.documents_identities
  for each row execute function public.set_updated_at();
create trigger documents_vehicles_updated before update on public.documents_vehicles
  for each row execute function public.set_updated_at();
create trigger documents_records_updated before update on public.documents_records
  for each row execute function public.set_updated_at();

-- Sin sesión no hay acceso; con sesión, solo a las filas propias.
revoke all on public.documents_identities, public.documents_vehicles, public.documents_records
  from anon, authenticated;
grant select, insert, update, delete
  on public.documents_identities, public.documents_vehicles, public.documents_records
  to authenticated;

alter table public.documents_identities enable row level security;
alter table public.documents_vehicles enable row level security;
alter table public.documents_records enable row level security;

create policy "Solo filas propias" on public.documents_identities for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "Solo filas propias" on public.documents_vehicles for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "Solo filas propias" on public.documents_records for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
