-- Let user admins sign any CMS user out of every device, effective immediately.
--
-- Ending a session removes its row from auth.sessions (refresh tokens go with it).
-- An access token stays cryptographically valid until it expires (up to 1 hour), so CMS
-- permission checks now also require the caller's session to still exist: a signed-out
-- user loses CMS data access at once, not when the token expires.

begin;

create or replace function public.cms_has_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.cms_users
    where user_id = auth.uid()
      and role = 'admin'
      and is_active = true
      and p_permission = any (permissions)
  )
  and exists (
    select 1
    from auth.sessions
    where id = nullif(auth.jwt()->>'session_id', '')::uuid
      and user_id = auth.uid()
  );
$$;

revoke all on function public.cms_has_permission(text) from public;
grant execute on function public.cms_has_permission(text) to authenticated;

-- Returns how many sessions were ended. Allowed for User Administration, or for yourself.
create or replace function public.cms_sign_out_user_everywhere(p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  ended integer;
begin
  if p_user_id is null then
    raise exception 'User is required.' using errcode = '22004';
  end if;

  if p_user_id <> auth.uid() and not public.cms_has_permission('user_admin') then
    raise exception 'You do not have access to User Administration.' using errcode = '42501';
  end if;

  if not exists (select 1 from public.cms_users where user_id = p_user_id) then
    raise exception 'User not found.' using errcode = 'P0002';
  end if;

  delete from auth.sessions where user_id = p_user_id;
  get diagnostics ended = row_count;
  return ended;
end;
$$;

revoke all on function public.cms_sign_out_user_everywhere(uuid) from public;
grant execute on function public.cms_sign_out_user_everywhere(uuid) to authenticated;

commit;
