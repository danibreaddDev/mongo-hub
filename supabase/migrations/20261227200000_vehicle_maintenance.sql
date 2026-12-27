-- Kilómetros y cambio de aceite de los vehículos. El próximo cambio se calcula, no se guarda.
alter table public.documents_vehicles
  add column current_km integer check (current_km >= 0),
  add column oil_change_date date,
  add column oil_change_km integer check (oil_change_km >= 0),
  add column oil_interval_km integer check (oil_interval_km > 0),
  add constraint documents_vehicles_km check (current_km >= oil_change_km);
