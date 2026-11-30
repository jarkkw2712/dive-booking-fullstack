-- Staff-facing code is separate from the UUID used by existing assignments.
alter table public.master_van_drivers add column if not exists driver_code text;
create unique index if not exists master_van_drivers_code_unique
  on public.master_van_drivers(lower(btrim(driver_code)))
  where driver_code is not null;
