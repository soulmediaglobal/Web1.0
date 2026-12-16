-- Employee records (HR data), separate from CMS sign-in accounts.
-- An employee is NOT a CMS user and cannot sign in; CMS users only get a new menu
-- permission, 'employees', that decides who may see and edit employee records.
-- Personal data (NIK, NPWP, bank account, BPJS) is only readable with that permission.

begin;

-- 1. New CMS permission.
alter table public.cms_users drop constraint cms_users_permissions_valid;
alter table public.cms_users add constraint cms_users_permissions_valid
  check (permissions <@ array['inquiries', 'employees', 'people', 'work', 'user_admin', 'audit_log']::text[]);

-- Users who had every menu keep "full access".
update public.cms_users
set permissions = array['inquiries', 'employees', 'people', 'work', 'user_admin', 'audit_log']
where permissions @> array['inquiries', 'people', 'work', 'user_admin', 'audit_log']::text[];

-- 2. Employees.
create table public.employees (
  id uuid primary key default gen_random_uuid(),
  employee_no text unique check (employee_no is null or char_length(employee_no) between 1 and 40),
  full_name text not null check (char_length(full_name) between 1 and 120),
  nickname text,
  birth_place text,
  birth_date date,
  gender text check (gender in ('male', 'female')),
  phone text,
  personal_email text,
  work_email text,
  ktp_address text,
  domicile_address text,
  nik text,
  npwp text,
  photo_path text,
  division text,
  position text,
  reports_to uuid references public.employees(id) on delete set null,
  employment_status text not null default 'contract'
    check (employment_status in ('permanent', 'contract', 'probation', 'intern', 'freelance')),
  join_date date,
  contract_end date,
  exit_date date,
  exit_reason text,
  emergency_name text,
  emergency_relation text,
  emergency_phone text,
  marital_status text check (marital_status in ('single', 'married', 'divorced', 'widowed')),
  dependents integer not null default 0 check (dependents between 0 and 20),
  bank_name text,
  bank_account_no text,
  bank_account_holder text,
  bpjs_kesehatan text,
  bpjs_ketenagakerjaan text,
  notes text,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index employees_name_idx on public.employees (full_name);
create index employees_contract_end_idx on public.employees (contract_end) where exit_date is null;

create or replace function public.touch_employees_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger employees_touch_updated_at
before update on public.employees
for each row execute function public.touch_employees_updated_at();

alter table public.employees enable row level security;

create policy "Employee access can manage employees"
on public.employees for all to authenticated
using (public.cms_has_permission('employees'))
with check (public.cms_has_permission('employees'));

revoke all on public.employees from anon;
grant select, insert, update, delete on public.employees to authenticated;

-- 3. Changes to employees appear in the User Audit Log (field names only, never values).
alter table public.cms_activity_log drop constraint cms_activity_log_area_check;
alter table public.cms_activity_log add constraint cms_activity_log_area_check
  check (area in ('inquiries', 'employees', 'people', 'work'));

create or replace function public.log_cms_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  log_area text := tg_argv[0];
  old_row jsonb;
  new_row jsonb;
  rec jsonb;
  changed text[] := '{}';
  log_action text;
begin
  if actor is null then
    return coalesce(new, old);
  end if;

  begin
    if tg_op = 'INSERT' then
      log_action := 'create';
      rec := to_jsonb(new);
    elsif tg_op = 'UPDATE' then
      log_action := 'update';
      old_row := to_jsonb(old);
      new_row := to_jsonb(new);
      rec := new_row;
      select coalesce(array_agg(n.key order by n.key), '{}')
      into changed
      from jsonb_each(new_row) as n
      where n.key not in ('updated_at', 'created_at', 'published_at')
        and n.value is distinct from old_row -> n.key;
      if cardinality(changed) = 0 then
        return new;
      end if;
    else
      log_action := 'delete';
      rec := to_jsonb(old);
    end if;

    insert into public.cms_activity_log (user_id, area, action, entity_id, entity_label, changed_fields)
    values (
      actor,
      log_area,
      log_action,
      nullif(rec->>'id', '')::uuid,
      left(coalesce(rec->>'name', rec->>'full_name', rec->>'identity_title', rec->>'organization', rec->>'slug'), 200),
      changed
    );
  exception when others then
    raise warning 'log_cms_activity failed: %', sqlerrm;
  end;

  return coalesce(new, old);
end;
$$;

create trigger employees_log_cms_activity
after insert or update or delete on public.employees
for each row execute function public.log_cms_activity('employees');

commit;
