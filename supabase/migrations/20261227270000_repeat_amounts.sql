-- Importes distintos en un movimiento que se repite. repeat_amount es el habitual, si el de este mes
-- es otro; repeat_amounts, los de fechas que aún no han llegado: {"2027-03": 1600}.
alter table public.money_transactions
  add column repeat_amount numeric(10, 2) check (repeat_amount > 0),
  add column repeat_amounts jsonb not null default '{}'
    check (jsonb_typeof(repeat_amounts) = 'object');
