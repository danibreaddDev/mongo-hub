-- Los cobros de las suscripciones se apuntan como gasto, y lo que pagan otras personas, como ingreso.
-- source dice de qué cobro o pago sale cada movimiento, para no apuntarlo dos veces.
alter table public.money_transactions add column source text;
create unique index money_transactions_source on public.money_transactions (user_id, source);
alter table public.money_subscriptions add column recorded_until date;
