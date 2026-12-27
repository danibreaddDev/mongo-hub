-- Movimientos que se repiten, como la nómina. Solo lo lleva el último: al llegar la fecha se apunta
-- el siguiente y pasa a llevarlo ese. repeat_from es la fecha desde la que se cuentan.
alter table public.money_transactions
  add column repeat text
    check (repeat in ('weekly', 'monthly', 'quarterly', 'biannual', 'yearly')),
  add column repeat_from date;
