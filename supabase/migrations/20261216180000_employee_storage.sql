-- Private storage for employee photos (and, later, employee documents).
-- Not public: files are only reachable through short-lived signed URLs, and only
-- by CMS users with Employee access. Files live under <employee id>/...

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('employees', 'employees', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "Employee access can read employee files"
on storage.objects for select to authenticated
using (bucket_id = 'employees' and public.cms_has_permission('employees'));

create policy "Employee access can upload employee files"
on storage.objects for insert to authenticated
with check (bucket_id = 'employees' and public.cms_has_permission('employees'));

create policy "Employee access can update employee files"
on storage.objects for update to authenticated
using (bucket_id = 'employees' and public.cms_has_permission('employees'))
with check (bucket_id = 'employees' and public.cms_has_permission('employees'));

create policy "Employee access can delete employee files"
on storage.objects for delete to authenticated
using (bucket_id = 'employees' and public.cms_has_permission('employees'));

commit;
