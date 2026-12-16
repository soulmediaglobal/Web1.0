-- History of one employee for the Employee detail page: every change, document upload/delete and
-- reveal of a sensitive number, with who did it. Readable by anyone with Employee access (they can
-- already see the employee), without needing User Audit Log access.

begin;

create or replace function public.cms_employee_history(p_employee_id uuid)
returns table (
  id uuid,
  action text,
  changed_fields text[],
  created_at timestamptz,
  actor_name text,
  actor_username text
)
language sql
stable
security definer
set search_path = ''
as $$
  select l.id, l.action, l.changed_fields, l.created_at, u.full_name, u.username
  from public.cms_activity_log l
  left join public.cms_users u on u.user_id = l.user_id
  where l.area = 'employees'
    and l.entity_id = p_employee_id
    and public.cms_has_permission('employees')
  order by l.created_at desc
  limit 200;
$$;

revoke all on function public.cms_employee_history(uuid) from public;
grant execute on function public.cms_employee_history(uuid) to authenticated;

commit;
