-- Step 7.4d · The history rebuilt (ficha 09, D-118): «El alumnado, bloque a bloque» needs, of each
-- student enrolled now, the attempt that counts of each assignment they started, to say how many of
-- each block they solved and to open its detail. «Cuándo» of each block comes from the same
-- attempts: the first opened and the last change. The rules are those of `group_work_stats`, written
-- in the same way, and those of `groupHistoryOf()` of the mock data, which the tests of both check
-- with the seed.
--
-- `security definer`, with the check of who calls first, like the other two functions of the
-- history (D-073): it only gives ids, states and dates of the attempts of the group, which its
-- teacher already reads. A group the user does not teach is `P0002`, that the client reads as
-- `not_found`.

-- One row per student enrolled now, also those who started nothing. Of each of them, the attempt
-- that counts of each assignment of the group they worked on: the first submitted or, while none is,
-- the first; practice does not change the data of the class (D-046). The attempts go in parallel
-- arrays of the row, so no answer comes close to the limit of 1000 rows of PostgREST: a group of 30
-- students and 40 exercises would be 1200 rows.
create function public.group_student_attempts(target_group_id uuid)
returns table (
  student_id uuid,
  student_name text,
  assignment_ids uuid[],
  attempt_ids uuid[],
  statuses text[],
  started_ats timestamptz[],
  updated_ats timestamptz[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_admin() or coalesce(public.teaches_group(target_group_id), false)) then
    raise exception 'Group not found' using errcode = 'P0002';
  end if;
  return query
  with enrolled as (
    select u.id, u.name
    from public.enrollment e
    join public.app_user u on u.id = e.user_id
    where e.group_id = target_group_id
  ),
  counted as (
    select distinct on (t.user_id, t.assignment_id)
      t.id, t.user_id, t.assignment_id, t.status, t.started_at, t.updated_at
    from public.attempt t
    join public.exercise_assignment a on a.id = t.assignment_id
    join enrolled e on e.id = t.user_id
    where a.group_id = target_group_id
    order by t.user_id, t.assignment_id, (t.status = 'submitted') desc, t.number
  )
  select
    e.id,
    e.name,
    coalesce(array_agg(c.assignment_id order by c.assignment_id) filter (where c.id is not null), '{}'),
    coalesce(array_agg(c.id order by c.assignment_id) filter (where c.id is not null), '{}'),
    coalesce(
      array_agg(c.status::text order by c.assignment_id) filter (where c.id is not null),
      '{}'
    ),
    coalesce(array_agg(c.started_at order by c.assignment_id) filter (where c.id is not null), '{}'),
    coalesce(array_agg(c.updated_at order by c.assignment_id) filter (where c.id is not null), '{}')
  from enrolled e
  left join counted c on c.user_id = e.id
  group by e.id, e.name
  order by e.name, e.id;
end;
$$;

revoke execute on function public.group_student_attempts(uuid) from public, anon;
grant execute on function public.group_student_attempts(uuid) to authenticated;
