-- Employee documents (contract, KTP, NPWP, diploma, CV, other). Files live in the private
-- 'employees' bucket under <employee id>/docs/; this table lists them. Only users with
-- Employee access can see or change them. Uploads and deletions appear in the User Audit Log
-- under the employee's name.

begin;

create table public.employee_documents (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  doc_type text not null check (doc_type in ('contract', 'ktp', 'npwp', 'diploma', 'cv', 'other')),
  label text check (label is null or char_length(label) between 1 and 120),
  file_path text not null unique,
  file_name text not null check (char_length(file_name) between 1 and 200),
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  valid_until date,
  uploaded_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint employee_documents_file_path_owner check (split_part(file_path, '/', 1) = employee_id::text)
);

create index employee_documents_employee_idx on public.employee_documents (employee_id, created_at desc);

alter table public.employee_documents enable row level security;

create policy "Employee access can manage employee documents"
on public.employee_documents for all to authenticated
using (public.cms_has_permission('employees'))
with check (public.cms_has_permission('employees'));

revoke all on public.employee_documents from anon;
grant select, insert, update, delete on public.employee_documents to authenticated;

create or replace function public.log_employee_document()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  doc public.employee_documents := coalesce(new, old);
  employee_name text;
begin
  if auth.uid() is null then
    return doc;
  end if;
  begin
    select full_name into employee_name from public.employees where id = doc.employee_id;
    insert into public.cms_activity_log (user_id, area, action, entity_id, entity_label, changed_fields)
    values (
      auth.uid(), 'employees', case when tg_op = 'INSERT' then 'create' else 'delete' end,
      doc.employee_id, left(coalesce(employee_name, 'Employee'), 200),
      array['document: ' || coalesce(doc.label, doc.doc_type)]
    );
  exception when others then
    raise warning 'log_employee_document failed: %', sqlerrm;
  end;
  return doc;
end;
$$;

revoke all on function public.log_employee_document() from public;

create trigger employee_documents_log_activity
after insert or delete on public.employee_documents
for each row execute function public.log_employee_document();

commit;
