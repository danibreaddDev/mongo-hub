-- Gastos que debe otra persona. Sin debt_amount, debe el importe entero.
-- Lo que paga se apunta como ingreso, con source 'debt:<id del gasto>:<id del pago>'.
alter table public.money_transactions
  add column debtor text,
  add column debt_amount numeric(10, 2) check (debt_amount > 0);
