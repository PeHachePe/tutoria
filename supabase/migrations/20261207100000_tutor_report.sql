-- Step 7.4k5 · «Informar de un problema» with the tutor (D-145, D-148).
-- A student sends what went wrong with either tutor: an optional comment and the latest turns of the
-- conversation they see, each with the version of its prompt, its model, its queries and its actions;
-- where they were (the exercise and its attempt, or the page of the general conversation); the
-- language, the version of the app and the browser. The app composes it, so what is sent is what the
-- student saw before sending. Only the administration, which manages the AI provider and the prompts,
-- reads the reports, and marks them as reviewed.

create table public.tutor_report (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_user (id) on delete cascade,
  -- About an attempt, or the general conversation outside any exercise (D-139)
  conversation text not null check (conversation in ('exercise', 'general')),
  attempt_id uuid references public.attempt (id) on delete cascade,
  -- The page of the area in the general conversation; none in a page the tutor cannot go to
  page text check (char_length(page) <= 50),
  comment text check (char_length(comment) <= 2000),
  -- The turns as the app showed them, oldest first, with what their queries gave: up to
  -- `REPORT_TURNS` and `MAX_REPORT_TURNS_BYTES` (tutor-report.ts)
  turns jsonb not null check (
    jsonb_typeof(turns) = 'array'
    and jsonb_array_length(turns) between 1 and 10
    and octet_length(turns::text) <= 500000
  ),
  language text not null check (language in ('es', 'en', 'ca')),
  app_version text not null check (char_length(app_version) between 1 and 50),
  browser text not null check (char_length(browser) <= 500),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  check ((conversation = 'exercise') = (attempt_id is not null)),
  check (conversation = 'general' or page is null)
);

create index tutor_report_created_at on public.tutor_report (created_at desc);
create index tutor_report_user_id on public.tutor_report (user_id, created_at);
create index tutor_report_attempt_id on public.tutor_report (attempt_id);

alter table public.tutor_report enable row level security;
revoke all on public.tutor_report from anon, authenticated;
grant select on public.tutor_report to authenticated;

-- The student reads their own reports; the administration, all of them. Nobody writes the table
-- directly: a report comes in through `report_tutor_problem()` and is reviewed through
-- `review_tutor_report()`.
create policy tutor_report_select on public.tutor_report
for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));

-- The only way in: an active student, about an attempt of their own or the general conversation,
-- with the time of the server. A few a day at most, so the list of the administration stays
-- readable: past them, `53400` (`rate_limited` in the app).
create function public.report_tutor_problem(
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
  if caller is null or not public.is_active_student(caller) then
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

revoke execute on function public.report_tutor_problem(
  text, jsonb, text, text, text, uuid, text, text
) from public, anon;
grant execute on function public.report_tutor_problem(
  text, jsonb, text, text, text, uuid, text, text
) to authenticated;

-- «Marcar como revisado»: only the administration, once; marking it again keeps the first time.
-- Answers when it was reviewed, or raises `P0002` if there is no such report.
create function public.review_tutor_report(report_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  reviewed timestamptz;
begin
  if not public.is_admin() then
    raise exception 'Only the administration reviews the reports' using errcode = '42501';
  end if;
  update public.tutor_report set reviewed_at = coalesce(reviewed_at, now())
  where id = report_id
  returning reviewed_at into reviewed;
  if reviewed is null then
    raise exception 'Report not found' using errcode = 'P0002';
  end if;
  return reviewed;
end;
$$;

revoke execute on function public.review_tutor_report(uuid) from public, anon;
grant execute on function public.review_tutor_report(uuid) to authenticated;
