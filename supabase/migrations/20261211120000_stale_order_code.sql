-- Step 7.4g5a · The new order that starts from a stale one is refused with `PT409`, no longer with
-- `40001` (D-111). PostgREST takes `40001` for a serialization failure and runs the transaction
-- again, so the function raised it again and again: the second of two tabs reordering at once never
-- got an answer, and the database looped on it. `PT409` answers 409 at once, and the app reads it
-- as the same conflict. Only the code changes; the grants stay with the functions.

-- Gives the blocks of the group the order of `block_ids`, which must be all of them, if the saved
-- order is still `previous_ids`. Security invoker: the RLS decides, so only the teacher of the group
-- or the administration reorders it.
create or replace function public.reorder_blocks(target_group_id uuid, block_ids uuid[], previous_ids uuid[])
returns void
language plpgsql
set search_path = ''
as $$
declare
  saved uuid[] := array(
    select id from public.class_block where group_id = target_group_id order by position
  );
begin
  -- Only if the user reads the blocks: for the rest, the checks below answer as they always did
  if cardinality(saved) > 0 and saved is distinct from previous_ids then
    raise exception 'The order of the blocks changed since it was read' using errcode = 'PT409';
  end if;

  if cardinality(saved) <> cardinality(block_ids)
     or cardinality(block_ids) <> (select count(distinct id) from unnest(block_ids) as ids (id)) then
    raise exception 'The new order must have every block of the group once'
      using errcode = '22023';
  end if;

  set constraints public.class_block_group_id_position_key deferred;

  update public.class_block b
  set position = ordered.position
  from unnest(block_ids) with ordinality as ordered (id, position)
  where b.id = ordered.id and b.group_id = target_group_id;

  -- A block of another group, or one the user cannot change, leaves rows without update
  if not found or (
    select count(*) from public.class_block b
    join unnest(block_ids) with ordinality as ordered (id, position) on ordered.id = b.id
    where b.group_id = target_group_id and b.position = ordered.position
  ) <> cardinality(block_ids) then
    raise exception 'The blocks are not those of the group' using errcode = '42501';
  end if;
end;
$$;

-- Gives the assignments of the block the order of `assignment_ids`, which must be all of them, if
-- the saved order is still `previous_ids`.
create or replace function public.reorder_assignments(
  target_block_id uuid,
  assignment_ids uuid[],
  previous_ids uuid[]
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  saved uuid[] := array(
    select id from public.exercise_assignment where block_id = target_block_id order by position
  );
begin
  if cardinality(saved) > 0 and saved is distinct from previous_ids then
    raise exception 'The order of the assignments changed since it was read'
      using errcode = 'PT409';
  end if;

  if cardinality(saved) <> cardinality(assignment_ids)
     or cardinality(assignment_ids)
       <> (select count(distinct id) from unnest(assignment_ids) as ids (id)) then
    raise exception 'The new order must have every assignment of the block once'
      using errcode = '22023';
  end if;

  set constraints public.exercise_assignment_block_id_position_key deferred;

  update public.exercise_assignment a
  set position = ordered.position
  from unnest(assignment_ids) with ordinality as ordered (id, position)
  where a.id = ordered.id and a.block_id = target_block_id;

  if not found or (
    select count(*) from public.exercise_assignment a
    join unnest(assignment_ids) with ordinality as ordered (id, position) on ordered.id = a.id
    where a.block_id = target_block_id and a.position = ordered.position
  ) <> cardinality(assignment_ids) then
    raise exception 'The assignments are not those of the block' using errcode = '42501';
  end if;
end;
$$;
