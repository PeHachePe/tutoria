-- Step 7.4i3 · Whoever signs in with a password the administration gave them (a new account, the
-- list of students of 5.2h or a reset) changes it before anything else (D-151). The server demands
-- it, not only the screen: until then, the row level security lets them do nothing but read their
-- own profile, and Auth lets them change their password, which is what clears the mark.

-- Set by the Edge Function `admin-users` (service_role) when it gives a password; cleared only by
-- the trigger below, when the password changes in Auth. Nobody can clear it by hand: the owner may
-- only change `privacy_notice_seen_at` of their row (2.1), and the column-level grant stays so.
alter table public.app_user add column must_change_password boolean not null default false;

-- The password changed in Auth: by the user themself (7.4h2, D-128) or by the administration, which
-- sets the mark again right after (admin-users). Auth writes the row as `supabase_auth_admin`, so
-- the trigger cannot tell one from the other: the order of admin-users does.
create function public.password_changed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.app_user set must_change_password = false
  where id = new.id and must_change_password;
  return new;
end;
$$;

revoke execute on function public.password_changed() from public, anon, authenticated;

create trigger password_changed
after update of encrypted_password on auth.users
for each row
when (old.encrypted_password is distinct from new.encrypted_password)
execute function public.password_changed();

-- The role of the session closes every policy and helper at once: null for a disabled account and,
-- now, for one that has to change its password.
create or replace function public.current_app_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.app_user
  where id = (select auth.uid()) and status = 'active' and not must_change_password;
$$;

-- Except reading oneself: the app needs the profile to know where to send them.
drop policy "Users read themselves; teachers, their students; admins, all" on public.app_user;

create policy "Users read themselves; teachers, their students; admins, all"
on public.app_user for select to authenticated
using (
  (id = (select auth.uid()) and status = 'active')
  or public.is_admin()
  or public.teaches_student(id)
);

-- The two policies that looked at the user without the role -----------------------------------------

drop policy data_deletion_request_select on public.data_deletion_request;

create policy data_deletion_request_select on public.data_deletion_request
for select to authenticated
using (
  (user_id = (select auth.uid()) and public.current_app_role() is not null)
  or (select public.is_admin())
);

drop policy tutor_report_select on public.tutor_report;

create policy tutor_report_select on public.tutor_report
for select to authenticated
using (
  (user_id = (select auth.uid()) and public.current_app_role() is not null)
  or (select public.is_admin())
);

-- The functions of the student that looked at the account without the role --------------------------
--
-- `is_active_student()` stays as it is: it also says who may be enrolled, and a student who has not
-- changed their password yet may. For the caller, the role of the session.

create or replace function public.request_data_deletion()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null or public.current_app_role() is distinct from 'student' then
    return null;
  end if;
  insert into public.data_deletion_request (user_id) values (caller)
  on conflict (user_id) do nothing;
  return (select requested_at from public.data_deletion_request where user_id = caller);
end;
$$;

create or replace function public.my_group_teachers()
returns table (group_id uuid, teacher_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, u.name
  from public.enrollment e
  join public.class_group g on g.id = e.group_id
  join public.app_user u on u.id = g.teacher_id
  where e.user_id = (select auth.uid())
    and public.current_app_role() = 'student';
$$;

create or replace function public.my_tutor_requests()
returns setof timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select r.received_at
  from public.student_request r
  where r.user_id = (select auth.uid())
    and r.kind = 'tutor'
    and r.received_at > now() - interval '1 day'
    and public.current_app_role() = 'student'
  order by r.received_at;
$$;

create or replace function public.my_exam_groups()
returns setof public.class_group
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.exam_groups_of((select auth.uid()))
  where public.current_app_role() is not null;
$$;

create or replace function public.report_tutor_problem(
  report_conversation text,
  report_turns jsonb,
  report_language text,
  report_app_version text,
  report_browser text,
  report_attempt_id uuid default null,
  report_page text default null,
  report_comment text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  reports_per_day constant integer := 20;
  new_id uuid;
begin
  if caller is null or public.current_app_role() is distinct from 'student' then
    raise exception 'Only an active student reports a problem with the tutor'
      using errcode = '42501';
  end if;
  if report_attempt_id is not null and not exists (
    select 1 from public.attempt where id = report_attempt_id and user_id = caller
  ) then
    raise exception 'Attempt not found' using errcode = 'P0002';
  end if;
  if (
    select count(*) from public.tutor_report
    where user_id = caller and created_at > now() - interval '1 day'
  ) >= reports_per_day then
    raise exception 'Too many reports today' using errcode = '53400';
  end if;
  insert into public.tutor_report (
    user_id, conversation, attempt_id, page, comment, turns, language, app_version, browser
  )
  values (
    caller,
    report_conversation,
    report_attempt_id,
    report_page,
    nullif(btrim(report_comment), ''),
    report_turns,
    report_language,
    report_app_version,
    report_browser
  )
  returning id into new_id;
  return new_id;
end;
$$;

-- The requests of the staff (the translation and the preview of the tutor, with service_role): the
-- Edge Functions ask here whether the caller is an active teacher or administrator.
create or replace function public.claim_staff_request(
  target_user_id uuid,
  request_kind public.staff_request_kind,
  per_minute integer,
  per_day integer default null
)
returns integer
language plpgsql
volatile
set search_path = ''
as $$
declare
  oldest timestamptz;
begin
  if not exists (
    select 1 from public.app_user
    where id = target_user_id and role in ('teacher', 'admin') and status = 'active'
      and not must_change_password
  ) then
    raise exception 'Only an active teacher or administrator' using errcode = 'P0003';
  end if;

  perform pg_advisory_xact_lock(hashtext(target_user_id::text || request_kind::text));

  delete from public.staff_request
  where user_id = target_user_id and kind = request_kind
    and received_at <= now() - interval '1 day';

  select received_at into oldest
  from public.staff_request
  where user_id = target_user_id and kind = request_kind
    and received_at > now() - interval '1 minute'
  order by received_at desc
  offset per_minute - 1
  limit 1;

  if oldest is not null then
    return greatest(1, ceil(extract(epoch from oldest + interval '1 minute' - now()))::integer);
  end if;

  if per_day is not null then
    select received_at into oldest
    from public.staff_request
    where user_id = target_user_id and kind = request_kind
    order by received_at desc
    offset per_day - 1
    limit 1;

    if oldest is not null then
      return greatest(1, ceil(extract(epoch from oldest + interval '1 day' - now()))::integer);
    end if;
  end if;

  insert into public.staff_request (user_id, kind) values (target_user_id, request_kind);
  return 0;
end;
$$;
