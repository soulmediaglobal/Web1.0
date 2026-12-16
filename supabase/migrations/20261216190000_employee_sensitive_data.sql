-- Sensitive employee numbers: NIK, NPWP, bank account number, BPJS Kesehatan and BPJS Ketenagakerjaan.
-- They can be written by users with Employee access, but not read directly: the app reads a masked
-- version (last 4 digits), and the full value only through cms_employee_reveal, which logs every reveal
-- in the User Audit Log.

begin;

-- 1. Digits only (the app strips spaces, dots and dashes before saving).
alter table public.employees
  add constraint employees_nik_format check (nik is null or nik ~ '^[0-9]{16}$'),
  add constraint employees_npwp_format check (npwp is null or npwp ~ '^[0-9]{15,16}$'),
  add constraint employees_bank_account_format check (bank_account_no is null or bank_account_no ~ '^[0-9]{5,30}$'),
  add constraint employees_bpjs_kesehatan_format check (bpjs_kesehatan is null or bpjs_kesehatan ~ '^[0-9]{8,20}$'),
  add constraint employees_bpjs_ketenagakerjaan_format check (bpjs_ketenagakerjaan is null or bpjs_ketenagakerjaan ~ '^[0-9]{8,20}$');

-- 2. Column-level read access: every column except the five sensitive numbers.
revoke select on public.employees from authenticated;
grant select (
  id, employee_no, full_name, nickname, birth_place, birth_date, gender, phone, personal_email, work_email,
  ktp_address, domicile_address, photo_path, division, position, reports_to, employment_status,
  join_date, contract_end, exit_date, exit_reason, emergency_name, emergency_relation, emergency_phone,
  marital_status, dependents, bank_name, bank_account_holder, notes, created_by, created_at, updated_at
) on public.employees to authenticated;

-- 3. Reveals are logged as their own action.
alter table public.cms_activity_log drop constraint cms_activity_log_action_check;
alter table public.cms_activity_log add constraint cms_activity_log_action_check
  check (action in ('create', 'update', 'delete', 'reveal'));

-- 4. Masked values: only the last 4 digits are visible.
create or replace function public.cms_employee_masked(p_employee_id uuid)
returns table (nik text, npwp text, bank_account_no text, bpjs_kesehatan text, bpjs_ketenagakerjaan text)
language sql
stable
security definer
set search_path = ''
as $$
  select
    case when e.nik is null then null else repeat('•', length(e.nik) - 4) || right(e.nik, 4) end,
    case when e.npwp is null then null else repeat('•', length(e.npwp) - 4) || right(e.npwp, 4) end,
    case when e.bank_account_no is null then null else repeat('•', greatest(length(e.bank_account_no) - 4, 0)) || right(e.bank_account_no, 4) end,
    case when e.bpjs_kesehatan is null then null else repeat('•', length(e.bpjs_kesehatan) - 4) || right(e.bpjs_kesehatan, 4) end,
    case when e.bpjs_ketenagakerjaan is null then null else repeat('•', length(e.bpjs_ketenagakerjaan) - 4) || right(e.bpjs_ketenagakerjaan, 4) end
  from public.employees e
  where e.id = p_employee_id
    and public.cms_has_permission('employees');
$$;

revoke all on function public.cms_employee_masked(uuid) from public;
grant execute on function public.cms_employee_masked(uuid) to authenticated;

-- 5. Full value of one field; every call is written to the User Audit Log.
create or replace function public.cms_employee_reveal(p_employee_id uuid, p_field text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  employee_name text;
  result text;
begin
  if not public.cms_has_permission('employees') then
    raise exception 'You do not have Employee access.' using errcode = '42501';
  end if;
  if p_field not in ('nik', 'npwp', 'bank_account_no', 'bpjs_kesehatan', 'bpjs_ketenagakerjaan') then
    raise exception 'Unknown field.' using errcode = '22023';
  end if;

  select full_name into employee_name from public.employees where id = p_employee_id;
  if employee_name is null then
    raise exception 'Employee not found.' using errcode = 'P0002';
  end if;

  execute format('select %I from public.employees where id = $1', p_field) into result using p_employee_id;

  insert into public.cms_activity_log (user_id, area, action, entity_id, entity_label, changed_fields)
  values (auth.uid(), 'employees', 'reveal', p_employee_id, left(employee_name, 200), array[p_field]);

  return result;
end;
$$;

revoke all on function public.cms_employee_reveal(uuid, text) from public;
grant execute on function public.cms_employee_reveal(uuid, text) to authenticated;

commit;
