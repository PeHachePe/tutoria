-- Step 7.2e · A new order says which one it starts from (D-111): Blocks open in two tabs, or by two
-- teachers of the class, no longer overwrites an order without knowing it.
-- Seed: Marta (...002) teaches 1.º DAW A (group ...001); its block «Tema 2» (...004) has three
-- assignments (...006, ...007 and ...008).
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

create function pg_temp.sign_in(user_id uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true);
end;
$$;

create function pg_temp.block_order() returns uuid[] language sql as $$
  select array(select id from class_block
    where group_id = '20000000-0000-4000-8000-000000000001' order by position)
$$;

create function pg_temp.assignment_order() returns uuid[] language sql as $$
  select array(select id from exercise_assignment
    where block_id = 'a0000000-0000-4000-8000-000000000004' order by position)
$$;

-- Marta
select pg_temp.sign_in('10000000-0000-4000-8000-000000000002');

-- What a tab read when it opened
create temporary table opened as
  select pg_temp.block_order() as blocks, pg_temp.assignment_order() as assignments;

select lives_ok(
  $$ select reorder_blocks('20000000-0000-4000-8000-000000000001',
       (select array(select unnest(blocks) order by 1) from opened), (select blocks from opened)) $$,
  'a tab reorders the blocks from the order it read'
);
select throws_ok(
  $$ select reorder_blocks('20000000-0000-4000-8000-000000000001',
       (select blocks from opened), (select blocks from opened)) $$,
  '40001', null,
  'another tab, still with that order, cannot overwrite the new one'
);
select is(
  pg_temp.block_order(),
  (select array(select unnest(blocks) order by 1) from opened),
  'the order saved first stays'
);
select lives_ok(
  $$ select create_block('20000000-0000-4000-8000-000000000001', 'Examen', 'es', '{}', false, null) $$,
  'a tab adds a block'
);
select throws_ok(
  $$ select reorder_blocks('20000000-0000-4000-8000-000000000001',
       (select array(select unnest(blocks) order by 1 desc) from opened),
       (select array(select unnest(blocks) order by 1) from opened)) $$,
  '40001', null,
  'another tab, without it, cannot reorder: its order is no longer the one saved'
);

select lives_ok(
  $$ select reorder_assignments('a0000000-0000-4000-8000-000000000004',
       (select array(select unnest(assignments) order by 1 desc) from opened),
       (select assignments from opened)) $$,
  'a tab reorders the exercises of a block from the order it read'
);
select throws_ok(
  $$ select reorder_assignments('a0000000-0000-4000-8000-000000000004',
       (select assignments from opened), (select assignments from opened)) $$,
  '40001', null,
  'another tab, still with that order, cannot overwrite it'
);
select is(
  pg_temp.assignment_order(),
  (select array(select unnest(assignments) order by 1 desc) from opened),
  'the order of the exercises saved first stays'
);

select * from finish();
rollback;
