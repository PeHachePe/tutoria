-- Step 7.4e · «Tus derechos», short version (GDPR arts. 15-21, docs/PLAN.md §2.1).
-- A student asks for the deletion of their data with one button; the request is a notice to the
-- administration, which disables or deletes the account (there is no deletion by the student, who
-- would be left out of their class). In a table of its own and not in `app_user`, which teachers
-- read: only the student and the administration see that it was asked for.

create table public.data_deletion_request (
  user_id uuid primary key references public.app_user (id) on delete cascade,
  requested_at timestamptz not null default now()
);

alter table public.data_deletion_request enable row level security;
revoke all on public.data_deletion_request from anon, authenticated;
grant select on public.data_deletion_request to authenticated;

create policy data_deletion_request_select on public.data_deletion_request
for select to authenticated
using (user_id = (select auth.uid()) or (select public.is_admin()));

-- The only way in: an active student asks for it, once, with the time of the server. Asking again
-- answers the first date. Answers null to anybody else.
create function public.request_data_deletion()
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
begin
  if caller is null or not public.is_active_student(caller) then
    return null;
  end if;
  insert into public.data_deletion_request (user_id) values (caller)
  on conflict (user_id) do nothing;
  return (select requested_at from public.data_deletion_request where user_id = caller);
end;
$$;

revoke execute on function public.request_data_deletion() from public, anon;
grant execute on function public.request_data_deletion() to authenticated;
