-- ============================================================
-- 014_payment_variables_picklist.sql
-- Generalizes payment variables into a company-scoped picklist
-- from which users define:
--   - Permanent payment variables
--   - Temporary payment variables
--   - Other Temporary payment variables with tax/pension rules:
--       * taxable_no_pension
--       * pension_non_taxable
--       * non_taxable_no_pension
--   - Terminal Benefits (linked to public.terminal_benefits)
-- ============================================================

-- ── 1. payment_variable_picklist ─────────────────────────────
create table if not exists public.payment_variable_picklist (
  id          uuid        primary key default gen_random_uuid(),
  company_id  uuid        not null references public.companies(id) on delete cascade,
  name        text        not null,
  description text        not null default '',
  active      boolean     not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create unique index if not exists payment_variable_picklist_company_name_uniq
  on public.payment_variable_picklist (company_id, lower(name));

create index if not exists payment_variable_picklist_company_idx
  on public.payment_variable_picklist (company_id, created_at);

alter table public.payment_variable_picklist enable row level security;

create policy "Users can view own company payment variable picklist"
  on public.payment_variable_picklist for select to authenticated
  using (company_id = public.current_user_company_id());

create policy "Admins can insert payment variable picklist"
  on public.payment_variable_picklist for insert to authenticated
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can update payment variable picklist"
  on public.payment_variable_picklist for update to authenticated
  using  (public.is_admin() and company_id = public.current_user_company_id())
  with check (public.is_admin() and company_id = public.current_user_company_id());

create policy "Admins can delete payment variable picklist"
  on public.payment_variable_picklist for delete to authenticated
  using (public.is_admin() and company_id = public.current_user_company_id());

grant select, insert, update, delete on public.payment_variable_picklist to authenticated;
grant select, insert, update, delete on public.payment_variable_picklist to service_role;

-- ── 2. Extend payment_variables ──────────────────────────────
alter table public.payment_variables
  add column if not exists picklist_item_id uuid references public.payment_variable_picklist(id) on delete cascade,
  add column if not exists treatment text;

alter table public.payment_variables
  drop constraint if exists payment_variables_category_check;

alter table public.payment_variables
  add constraint payment_variables_category_check
    check (category in ('Permanent', 'Temporary', 'Other Temporary'));

alter table public.payment_variables
  drop constraint if exists payment_variables_treatment_check;

alter table public.payment_variables
  add constraint payment_variables_treatment_check
    check (
      treatment is null
      or treatment in ('taxable_no_pension', 'pension_non_taxable', 'non_taxable_no_pension')
    );

alter table public.payment_variables
  drop constraint if exists payment_variables_other_temp_treatment_check;

alter table public.payment_variables
  add constraint payment_variables_other_temp_treatment_check
    check (
      (category <> 'Other Temporary' and treatment is null)
      or (category = 'Other Temporary' and treatment is not null)
    );

-- ── 3. Extend terminal_benefits ──────────────────────────────
alter table public.terminal_benefits
  add column if not exists picklist_item_id uuid references public.payment_variable_picklist(id) on delete set null;

-- ── 4. Backfill existing records into picklist ───────────────
insert into public.payment_variable_picklist (company_id, name, active)
select distinct on (company_id, lower(name))
  company_id,
  name,
  active
from public.payment_variables
where trim(name) <> ''
on conflict (company_id, lower(name)) do nothing;

insert into public.payment_variable_picklist (company_id, name, description, active)
select distinct on (company_id, lower(name))
  company_id,
  name,
  description,
  active
from public.terminal_benefits
where trim(name) <> ''
on conflict (company_id, lower(name)) do nothing;

update public.payment_variables pv
set picklist_item_id = pl.id
from public.payment_variable_picklist pl
where pv.picklist_item_id is null
  and pl.company_id = pv.company_id
  and lower(pl.name) = lower(pv.name);

update public.terminal_benefits tb
set picklist_item_id = pl.id
from public.payment_variable_picklist pl
where tb.picklist_item_id is null
  and pl.company_id = tb.company_id
  and lower(pl.name) = lower(tb.name);

create unique index if not exists payment_variables_company_picklist_uniq
  on public.payment_variables (company_id, picklist_item_id)
  where picklist_item_id is not null;

-- ── 5. Integrity & name-sync triggers ────────────────────────
create or replace function public.guard_payment_variable_picklist_link()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  pl_company uuid;
  pl_name    text;
begin
  if new.picklist_item_id is not null then
    select company_id, name
      into pl_company, pl_name
    from public.payment_variable_picklist
    where id = new.picklist_item_id;

    if pl_company is null then
      raise exception 'Selected picklist item does not exist.';
    end if;

    if pl_company <> new.company_id then
      raise exception 'Picklist item must belong to your company.';
    end if;

    new.name := pl_name;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_payment_variable_picklist_link on public.payment_variables;
create trigger trg_guard_payment_variable_picklist_link
  before insert or update on public.payment_variables
  for each row
  execute function public.guard_payment_variable_picklist_link();

drop trigger if exists trg_guard_terminal_benefit_picklist_link on public.terminal_benefits;
create trigger trg_guard_terminal_benefit_picklist_link
  before insert or update on public.terminal_benefits
  for each row
  execute function public.guard_payment_variable_picklist_link();

-- Cascade picklist renames to payment_variables and terminal_benefits
create or replace function public.sync_picklist_item_rename()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.name is distinct from old.name then
    update public.payment_variables
    set name = new.name,
        updated_at = now()
    where picklist_item_id = new.id;

    update public.terminal_benefits
    set name = new.name,
        updated_at = now()
    where picklist_item_id = new.id;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_sync_picklist_item_rename on public.payment_variable_picklist;
create trigger trg_sync_picklist_item_rename
  before update on public.payment_variable_picklist
  for each row
  execute function public.sync_picklist_item_rename();
