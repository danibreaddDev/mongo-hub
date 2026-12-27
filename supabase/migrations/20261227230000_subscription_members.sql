-- Personas con las que se comparte cada suscripción: su parte, desde cuándo pagan y sus pagos.
-- Lo que deben se calcula, no se guarda.
alter table public.money_subscriptions
  add column members jsonb not null default '[]' check (jsonb_typeof(members) = 'array');
