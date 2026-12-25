-- Módulo de música: tablas, permisos y seguridad por usuario.
-- Equivale a la migración local de src/main/database.ts, con dueño por fila.

create function public.set_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.music_albums (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (title <> ''),
  artist text not null check (artist <> ''),
  format text not null check (format in ('vinyl', 'cd', 'digital', 'cassette')),
  year integer,
  genre text,
  label text,
  condition text,
  purchase_date date,
  price numeric check (price >= 0),
  rating integer check (rating between 1 and 5),
  cover_url text check (cover_url like 'https://%'),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.music_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (name <> ''),
  type text not null check (type in ('concert', 'festival', 'club', 'other')),
  date date not null,
  artists text,
  venue text,
  city text,
  price numeric check (price >= 0),
  rating integer check (rating between 1 and 5),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index music_albums_user_idx on public.music_albums (user_id, created_at desc);
create index music_events_user_idx on public.music_events (user_id, created_at desc);

create trigger music_albums_updated before update on public.music_albums
  for each row execute function public.set_updated_at();
create trigger music_events_updated before update on public.music_events
  for each row execute function public.set_updated_at();

-- Sin sesión no hay acceso; con sesión, solo a las filas propias.
revoke all on public.music_albums, public.music_events from anon, authenticated;
grant select, insert, update, delete on public.music_albums, public.music_events to authenticated;

alter table public.music_albums enable row level security;
alter table public.music_events enable row level security;

create policy "Solo filas propias" on public.music_albums for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "Solo filas propias" on public.music_events for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
