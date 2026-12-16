-- CMS Configuration: user administration, per-menu permissions, login audit, content activity log.
--
-- Permission keys (one per CMS menu):
--   inquiries   -> Operations / Contact Inquiries
--   people      -> Content / People
--   work        -> Content / Work
--   user_admin  -> Configuration / User Administration
--   audit_log   -> Configuration / User Audit Log
--
-- Permissions are enforced in the database (restrictive RLS), not only by hiding menus.

begin;

-- ---------------------------------------------------------------------------
-- 1. CMS user profile + permissions
-- ---------------------------------------------------------------------------
alter table public.cms_users
  add column if not exists username text,
  add column if not exists full_name text,
  add column if not exists email text,
  add column if not exists permissions text[] not null default '{}',
  add column if not exists created_by uuid references auth.users(id) on delete set null;

-- Backfill existing CMS users: profile from auth.users, full access (they were all full admins).
update public.cms_users as cu
set
  email = u.email,
  full_name = coalesce(cu.full_name, nullif(u.raw_user_meta_data->>'full_name', ''), split_part(u.email, '@', 1)),
  username = coalesce(
    cu.username,
    case
      when char_length(lower(regexp_replace(split_part(u.email, '@', 1), '[^a-zA-Z0-9._-]', '', 'g'))) >= 3
        then left(lower(regexp_replace(split_part(u.email, '@', 1), '[^a-zA-Z0-9._-]', '', 'g')), 32)
      else 'user-' || left(cu.user_id::text, 8)
    end
  ),
  permissions = case
    when cardinality(cu.permissions) = 0 then array['inquiries', 'people', 'work', 'user_admin', 'audit_log']
    else cu.permissions
  end
from auth.users as u
where u.id = cu.user_id;

alter table public.cms_users
  alter column username set not null,
  alter column full_name set not null,
  alter column email set not null,
  add constraint cms_users_username_format check (username ~ '^[a-z0-9._-]{3,32}$'),
  add constraint cms_users_full_name_length check (char_length(full_name) between 1 and 120),
  add constraint cms_users_permissions_valid
    check (permissions <@ array['inquiries', 'people', 'work', 'user_admin', 'audit_log']::text[]);

create unique index if not exists cms_users_username_key on public.cms_users (username);
create unique index if not exists cms_users_email_key on public.cms_users (lower(email));

-- ---------------------------------------------------------------------------
-- 2. Permission helper
-- ---------------------------------------------------------------------------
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
  );
$$;

revoke all on function public.cms_has_permission(text) from public;
grant execute on function public.cms_has_permission(text) to authenticated;

-- User admins and auditors can see every CMS user (writes go through the cms-user-admin Edge Function).
create policy "User admins and auditors can read all CMS users"
on public.cms_users
for select
to authenticated
using (public.cms_has_permission('user_admin') or public.cms_has_permission('audit_log'));

-- ---------------------------------------------------------------------------
-- 3. Per-menu access, enforced on top of the existing admin policies.
--    RESTRICTIVE policies are AND-ed with the existing permissive ones.
--    They only apply to signed-in users; the public website reads as anon.
-- ---------------------------------------------------------------------------
create policy "CMS permission required: inquiries"
on public.contact_inquiries as restrictive for all to authenticated
using (public.cms_has_permission('inquiries'))
with check (public.cms_has_permission('inquiries'));

create policy "CMS permission required: people"
on public.leadership as restrictive for all to authenticated
using (public.cms_has_permission('people'))
with check (public.cms_has_permission('people'));

create policy "CMS permission required: work"
on public.case_studies as restrictive for all to authenticated
using (public.cms_has_permission('work'))
with check (public.cms_has_permission('work'));

create policy "CMS permission required: work tags"
on public.case_study_tags as restrictive for all to authenticated
using (public.cms_has_permission('work'))
with check (public.cms_has_permission('work'));

create policy "CMS permission required: work system points"
on public.case_study_system_points as restrictive for all to authenticated
using (public.cms_has_permission('work'))
with check (public.cms_has_permission('work'));

create policy "CMS permission required: work testimonials"
on public.case_study_testimonials as restrictive for all to authenticated
using (public.cms_has_permission('work'))
with check (public.cms_has_permission('work'));

create policy "CMS permission required: people media"
on storage.objects as restrictive for all to authenticated
using (bucket_id <> 'people' or public.cms_has_permission('people'))
with check (bucket_id <> 'people' or public.cms_has_permission('people'));

create policy "CMS permission required: work media"
on storage.objects as restrictive for all to authenticated
using (bucket_id <> 'work' or public.cms_has_permission('work'))
with check (bucket_id <> 'work' or public.cms_has_permission('work'));

-- ---------------------------------------------------------------------------
-- 4. Username login: resolve a username to its email (active users only).
-- ---------------------------------------------------------------------------
create or replace function public.cms_login_email(p_identifier text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select email
  from public.cms_users
  where is_active = true
    and username = lower(trim(p_identifier))
  limit 1;
$$;

revoke all on function public.cms_login_email(text) from public;
grant execute on function public.cms_login_email(text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Login history, recorded server-side for every new Supabase Auth session.
-- ---------------------------------------------------------------------------
create table public.login_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid,
  ip_address text,
  user_agent text,
  city text,
  country text,
  logged_in_at timestamptz not null default now()
);

create index login_history_user_idx on public.login_history (user_id, logged_in_at desc);
create index login_history_time_idx on public.login_history (logged_in_at desc);
create unique index login_history_session_key on public.login_history (session_id) where session_id is not null;

alter table public.login_history enable row level security;

create policy "CMS users can read own login history"
on public.login_history for select to authenticated
using (user_id = auth.uid());

create policy "Auditors and user admins can read all login history"
on public.login_history for select to authenticated
using (public.cms_has_permission('audit_log') or public.cms_has_permission('user_admin'));

grant select on public.login_history to authenticated;

-- Last sign-in per user (respects login_history RLS of the caller).
create view public.cms_user_last_login
with (security_invoker = on) as
select user_id, max(logged_in_at) as last_login_at, count(*) as login_count
from public.login_history
group by user_id;

grant select on public.cms_user_last_login to authenticated;

create or replace function public.record_cms_login()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  payload jsonb := to_jsonb(new);
begin
  -- Never let audit logging break a sign-in.
  begin
    if exists (select 1 from public.cms_users where user_id = new.user_id) then
      insert into public.login_history (user_id, session_id, ip_address, user_agent, logged_in_at)
      values (
        new.user_id,
        new.id,
        nullif(split_part(payload->>'ip', '/', 1), ''),
        nullif(payload->>'user_agent', ''),
        coalesce((payload->>'created_at')::timestamptz, now())
      )
      on conflict (session_id) where session_id is not null do nothing;
    end if;
  exception when others then
    raise warning 'record_cms_login failed: %', sqlerrm;
  end;
  return new;
end;
$$;

revoke all on function public.record_cms_login() from public;

drop trigger if exists on_auth_session_record_cms_login on auth.sessions;
create trigger on_auth_session_record_cms_login
after insert on auth.sessions
for each row execute function public.record_cms_login();

-- City/country are looked up by the browser right after sign-in and attached to the
-- caller's own current session row only (IP and device stay server-recorded).
create or replace function public.cms_set_login_location(p_city text, p_country text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.login_history
  set city = left(nullif(trim(p_city), ''), 120),
      country = left(nullif(trim(p_country), ''), 120)
  where user_id = auth.uid()
    and session_id = nullif(auth.jwt()->>'session_id', '')::uuid
    and city is null
    and country is null;
$$;

revoke all on function public.cms_set_login_location(text, text) from public;
grant execute on function public.cms_set_login_location(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Content activity log (People, Work, Contact Inquiries).
-- ---------------------------------------------------------------------------
create table public.cms_activity_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  area text not null check (area in ('inquiries', 'people', 'work')),
  action text not null check (action in ('create', 'update', 'delete')),
  entity_id uuid,
  entity_label text,
  changed_fields text[] not null default '{}',
  created_at timestamptz not null default now()
);

create index cms_activity_log_time_idx on public.cms_activity_log (created_at desc);
create index cms_activity_log_user_idx on public.cms_activity_log (user_id, created_at desc);

alter table public.cms_activity_log enable row level security;

create policy "CMS users can read own activity"
on public.cms_activity_log for select to authenticated
using (user_id = auth.uid());

create policy "Auditors and user admins can read all activity"
on public.cms_activity_log for select to authenticated
using (public.cms_has_permission('audit_log') or public.cms_has_permission('user_admin'));

grant select on public.cms_activity_log to authenticated;

-- Row-level logger for People and Contact Inquiries. Only changes made by a signed-in
-- CMS user are logged (public form submissions and service-role jobs are skipped).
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
      left(coalesce(rec->>'name', rec->>'identity_title', rec->>'organization', rec->>'slug'), 200),
      changed
    );
  exception when others then
    raise warning 'log_cms_activity failed: %', sqlerrm;
  end;

  return coalesce(new, old);
end;
$$;

revoke all on function public.log_cms_activity() from public;

create trigger leadership_log_cms_activity
after insert or update or delete on public.leadership
for each row execute function public.log_cms_activity('people');

create trigger contact_inquiries_log_cms_activity
after insert or update or delete on public.contact_inquiries
for each row execute function public.log_cms_activity('inquiries');

-- Work: a case study and its tags/points/testimonial are saved together by
-- save_work_case_study, so it is logged once per save with a before/after diff.
create or replace function public.cms_work_snapshot(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select (to_jsonb(cs) - 'created_at' - 'updated_at' - 'published_at')
    || jsonb_build_object(
      'tags', coalesce((
        select jsonb_agg(t.tag order by t.tag)
        from public.case_study_tags as t where t.case_study_id = cs.id
      ), '[]'::jsonb),
      'system_points', coalesce((
        select jsonb_agg(jsonb_build_object('title', p.title, 'description', p.description, 'sort_order', p.sort_order) order by p.sort_order, p.title)
        from public.case_study_system_points as p where p.case_study_id = cs.id
      ), '[]'::jsonb),
      'testimonial', (
        select jsonb_build_object('quote', tm.quote, 'author', tm.author, 'role', tm.role)
        from public.case_study_testimonials as tm where tm.case_study_id = cs.id
        limit 1
      )
    )
  from public.case_studies as cs
  where cs.id = p_id;
$$;

revoke all on function public.cms_work_snapshot(uuid) from public;

-- Same behaviour as before, now with an explicit Work permission check and activity logging.
create or replace function public.save_work_case_study(
  p_id uuid,
  p_content jsonb,
  p_tags text[],
  p_points jsonb,
  p_testimonial jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_id uuid;
  next_status text := p_content->>'status';
  previous_status text;
  before_state jsonb;
  after_state jsonb;
  changed text[] := '{}';
begin
  if not public.cms_has_permission('work') then
    raise exception 'You do not have access to Work.' using errcode = '42501';
  end if;

  if p_id is null then
    insert into public.case_studies (
      slug, number, category, sector, type, client, name, summary, image_url,
      image_alt, featured, challenge, status, sort_order, published_at
    ) values (
      p_content->>'slug', p_content->>'number', p_content->>'category', p_content->>'sector',
      p_content->>'type', p_content->>'client', p_content->>'name', p_content->>'summary',
      p_content->>'image_url', p_content->>'image_alt', (p_content->>'featured')::boolean,
      p_content->>'challenge', next_status, (p_content->>'sort_order')::integer,
      case when next_status = 'published' then now() else null end
    ) returning id into target_id;
  else
    select status into previous_status from public.case_studies where id = p_id;
    if not found then raise exception 'Case study not found.'; end if;
    before_state := public.cms_work_snapshot(p_id);
    update public.case_studies set
      slug = p_content->>'slug', number = p_content->>'number', category = p_content->>'category',
      sector = p_content->>'sector', type = p_content->>'type', client = p_content->>'client',
      name = p_content->>'name', summary = p_content->>'summary', image_url = p_content->>'image_url',
      image_alt = p_content->>'image_alt', featured = (p_content->>'featured')::boolean,
      challenge = p_content->>'challenge', status = next_status,
      sort_order = (p_content->>'sort_order')::integer,
      published_at = case
        when next_status = 'published' and previous_status <> 'published' then now()
        when next_status <> 'published' then null
        else published_at
      end
    where id = p_id;
    target_id := p_id;
  end if;

  delete from public.case_study_tags where case_study_id = target_id;
  insert into public.case_study_tags (case_study_id, tag)
  select target_id, tag from unnest(coalesce(p_tags, array[]::text[])) as tag;

  delete from public.case_study_system_points where case_study_id = target_id;
  insert into public.case_study_system_points (case_study_id, title, description, sort_order)
  select target_id, point->>'title', point->>'description', (point->>'sort_order')::integer
  from jsonb_array_elements(coalesce(p_points, '[]'::jsonb)) as point;

  delete from public.case_study_testimonials where case_study_id = target_id;
  if p_testimonial is not null and p_testimonial <> 'null'::jsonb then
    insert into public.case_study_testimonials (case_study_id, quote, author, role)
    values (target_id, p_testimonial->>'quote', p_testimonial->>'author', p_testimonial->>'role');
  end if;

  -- Activity log: one entry per save; skip saves that changed nothing.
  if p_id is null then
    insert into public.cms_activity_log (user_id, area, action, entity_id, entity_label)
    values (auth.uid(), 'work', 'create', target_id, left(p_content->>'name', 200));
  else
    after_state := public.cms_work_snapshot(target_id);
    select coalesce(array_agg(a.key order by a.key), '{}')
    into changed
    from jsonb_each(after_state) as a
    where a.value is distinct from before_state -> a.key;

    if cardinality(changed) > 0 then
      insert into public.cms_activity_log (user_id, area, action, entity_id, entity_label, changed_fields)
      values (auth.uid(), 'work', 'update', target_id, left(p_content->>'name', 200), changed);
    end if;
  end if;

  return target_id;
end;
$$;

revoke all on function public.save_work_case_study(uuid, jsonb, text[], jsonb, jsonb) from public;
grant execute on function public.save_work_case_study(uuid, jsonb, text[], jsonb, jsonb) to authenticated;

commit;
