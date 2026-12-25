-- Discos: fecha de adquisición, top de canciones y sin estado ni precio.

alter table public.music_albums rename column purchase_date to acquired_date;
alter table public.music_albums drop column condition;
alter table public.music_albums drop column price;

-- Lista ordenada de { title, rating }: la posición es el puesto en el top.
alter table public.music_albums
  add column songs jsonb not null default '[]' check (jsonb_typeof(songs) = 'array');
