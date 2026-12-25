-- Último día de los eventos que duran varios. Nulo si es de un solo día.
alter table public.music_events
  add column end_date date,
  add constraint music_events_dates check (end_date >= date);
