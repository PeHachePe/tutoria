-- Step 7.4j · The student page (ficha 14, D-133): the history says who got stuck in each block and
-- in each exercise, not only how many, with a link to the page of each. `group_work_stats` gives
-- their ids instead of their count (`stuck_student_ids`, sorted, none twice); their names come from
-- `group_student_attempts`, which the history already reads. The rest of the function does not
-- change. A function cannot change the columns it returns, so it is dropped and created again, with
-- the same privileges.

drop function public.group_work_stats(uuid);

create function public.group_work_stats(target_group_id uuid)
returns table (
  id uuid,
  block_id uuid,
  is_block boolean,
  students integer,
  assignments integer,
  attempts integer,
  active_students integer,
  hints integer,
  solved integer,
  median_seconds integer,
  stuck_student_ids uuid[]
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
    select e.user_id from public.enrollment e where e.group_id = target_group_id
  ),
  counted as (
    select distinct on (t.user_id, t.assignment_id)
      t.id, t.user_id, t.assignment_id, t.status, t.started_at, t.finished_at
    from public.attempt t
    join public.exercise_assignment a on a.id = t.assignment_id
    join enrolled e on e.user_id = t.user_id
    where a.group_id = target_group_id
    order by t.user_id, t.assignment_id, (t.status = 'submitted') desc, t.number
  ),
  counted_assignment as (
    select a.id, a.block_id, a.exercise_id, a.position
    from public.exercise_assignment a
    where a.group_id = target_group_id
      and (not a.is_hidden or exists (select 1 from counted c where c.assignment_id = a.id))
  ),
  -- The runs of each attempt, in order, and the tests each failed (`record_run`). Consecutive runs
  -- failing one same test are an island: its number minus the position among the runs where that
  -- test failed stays the same along it. The longest island of an attempt is its longest streak,
  -- as `longestFailureStreak()`.
  run as (
    select c.id as attempt_id, p.detail,
      row_number() over (partition by c.id order by p.timestamp, p.id) as run_number
    from counted c
    join public.process_event p on p.attempt_id = c.id and p.type = 'run'
  ),
  failure as (
    select r.attempt_id, failed.test_id,
      r.run_number - row_number() over (
        partition by r.attempt_id, failed.test_id order by r.run_number
      ) as island
    from run r
    cross join lateral jsonb_array_elements_text(r.detail -> 'failedTestIds') as failed(test_id)
  ),
  streak as (
    select i.attempt_id, max(i.runs) as longest
    from (
      select f.attempt_id, count(*) as runs
      from failure f
      group by f.attempt_id, f.test_id, f.island
    ) i
    group by i.attempt_id
  ),
  hint as (
    select p.attempt_id, count(*) as requested
    from public.process_event p
    join counted c on c.id = p.attempt_id
    where p.type = 'hint_requested'
    group by p.attempt_id
  )
  select
    coalesce(a.id, b.id),
    b.id,
    grouping(a.id) = 1,
    (select count(*) from enrolled)::integer,
    count(distinct a.id)::integer,
    count(c.id)::integer,
    count(distinct c.user_id)::integer,
    coalesce(sum(h.requested), 0)::integer,
    (count(c.id) filter (where c.status in ('passed', 'submitted')))::integer,
    coalesce(
      round(
        (percentile_cont(0.5) within group (
          order by extract(epoch from c.finished_at - c.started_at)
        ) filter (where c.status = 'submitted'))::numeric
      ),
      0
    )::integer,
    coalesce(
      array_agg(distinct c.user_id) filter (where s.longest >= x.max_repeated_failures),
      '{}'
    )
  from public.class_block b
  left join counted_assignment a on a.block_id = b.id
  left join public.exercise x on x.id = a.exercise_id
  left join counted c on c.assignment_id = a.id
  left join hint h on h.attempt_id = c.id
  left join streak s on s.attempt_id = c.id
  where b.group_id = target_group_id
  group by grouping sets ((b.id, b.position), (b.id, b.position, a.id, a.position))
  -- The set of the assignments gives a row without one for a block that has none.
  having grouping(a.id) = 1 or a.id is not null
  order by b.position, grouping(a.id) desc, a.position;
end;
$$;

revoke execute on function public.group_work_stats(uuid) from public, anon;
grant execute on function public.group_work_stats(uuid) to authenticated;
