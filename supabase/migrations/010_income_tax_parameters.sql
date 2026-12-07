-- ============================================================
-- 010_income_tax_parameters.sql
-- Company-scoped income tax (PAYE) bands supporting both:
--   1. General / all-period defaults (payroll_period_id IS NULL)
--   2. Period-specific overrides (payroll_period_id = <period>)
-- ============================================================

create table if not exists public.income_tax_bands (
  id                uuid           primary key default gen_random_uuid(),
  company_id        uuid           not null references public.companies(id) on delete cascade,
  payroll_period_id uuid           references public.payroll_periods(id) on delete cascade,
  category          integer        not null check (category between 1 and 13),
  min_amount        numeric(15, 2) not null default 0 check (min_amount >= 0),
  max_amount        numeric(15, 2) not null check (max_amount > min_amount),
  percent           numeric(6, 2)  not null default 0 check (percent >= 0 and percent <= 100),
  add_amount        numeric(15, 2) not null default 0 check (add_amount >= 0),
  created_at        timestamptz    not null default now(),
  updated_at        timestamptz    not null default now()
);

-- One general (NULL period) row per category per company,
-- and one period-specific row per (company, period, category).
create unique index if not exists income_tax_bands_global_uniq
  on public.income_tax_bands (company_id, category)
  where payroll_period_id is null;

create unique index if not exists income_tax_bands_period_uniq
  on public.income_tax_bands (company_id, payroll_period_id, category)
  where payroll_period_id is not null;

create index if not exists income_tax_bands_lookup_idx
  on public.income_tax_bands (company_id, payroll_period_id, category);

-- Ensure any linked payroll_period_id belongs to the same company
create or replace function public.guard_income_tax_band_row()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  period_company uuid;
begin
  if new.payroll_period_id is not null then
    select company_id
      into period_company
    from public.payroll_periods
    where id = new.payroll_period_id;

    if period_company is null then
      raise exception 'Selected payroll period does not exist.';
    end if;

    if period_company <> new.company_id then
      raise exception 'Payroll period must belong to the same company.';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_income_tax_band_row on public.income_tax_bands;
create trigger trg_guard_income_tax_band_row
  before insert or update on public.income_tax_bands
  for each row
  execute function public.guard_income_tax_band_row();

alter table public.income_tax_bands enable row level security;

create policy "Users can view own company income tax bands"
  on public.income_tax_bands for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Admins can insert income tax bands"
  on public.income_tax_bands for insert to authenticated
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can update income tax bands"
  on public.income_tax_bands for update to authenticated
  using  (public.is_admin() and company_id = public.current_user_company_id())
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can delete income tax bands"
  on public.income_tax_bands for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.income_tax_bands to authenticated;
grant select, insert, update, delete on public.income_tax_bands to service_role;

-- Atomic replacement RPC for either global (p_payroll_period_id IS NULL)
-- or period-specific bands. Passing an empty array clears that scope
-- (e.g. reverting a payroll period override back to the global schedule).
create or replace function public.replace_income_tax_bands(
  p_payroll_period_id uuid default null,
  p_bands jsonb default '[]'::jsonb
)
returns setof public.income_tax_bands
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company_id   uuid;
  v_period_co    uuid;
  v_item         jsonb;
  v_idx          integer := 0;
  v_category     integer;
  v_min          numeric(15, 2);
  v_max          numeric(15, 2);
  v_percent      numeric(6, 2);
  v_add_amount   numeric(15, 2);
begin
  if not public.is_admin() then
    raise exception 'Only system administrators can update income tax parameters.';
  end if;

  v_company_id := public.current_user_company_id();
  if v_company_id is null then
    raise exception 'No active company found for current user.';
  end if;

  if p_payroll_period_id is not null then
    select company_id
      into v_period_co
    from public.payroll_periods
    where id = p_payroll_period_id;

    if v_period_co is null or v_period_co <> v_company_id then
      raise exception 'Selected payroll period does not belong to your company.';
    end if;
  end if;

  if p_payroll_period_id is null then
    delete from public.income_tax_bands
    where company_id = v_company_id
      and payroll_period_id is null;
  else
    delete from public.income_tax_bands
    where company_id = v_company_id
      and payroll_period_id = p_payroll_period_id;
  end if;

  if p_bands is not null and jsonb_typeof(p_bands) = 'array' then
    for v_item in select * from jsonb_array_elements(p_bands)
    loop
      v_idx := v_idx + 1;
      v_category   := coalesce((v_item->>'category')::integer, v_idx);
      v_min        := coalesce((v_item->>'min')::numeric, 0);
      v_max        := coalesce((v_item->>'max')::numeric, 0);
      v_percent    := coalesce((v_item->>'percent')::numeric, 0);
      v_add_amount := coalesce((v_item->>'addAmount')::numeric, 0);

      insert into public.income_tax_bands (
        company_id,
        payroll_period_id,
        category,
        min_amount,
        max_amount,
        percent,
        add_amount
      ) values (
        v_company_id,
        p_payroll_period_id,
        v_category,
        v_min,
        v_max,
        v_percent,
        v_add_amount
      );
    end loop;
  end if;

  return query
  select *
  from public.income_tax_bands
  where company_id = v_company_id
    and (
      (p_payroll_period_id is null and payroll_period_id is null)
      or payroll_period_id = p_payroll_period_id
    )
  order by category asc;
end;
$$;

revoke all on function public.replace_income_tax_bands(uuid, jsonb) from public;
grant execute on function public.replace_income_tax_bands(uuid, jsonb) to authenticated;
