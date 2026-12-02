-- Step 7.4e · The request to delete the data and the open classes that tie a role. Seed: Lucía
-- (...011) and Hugo (...012) are students of 1.º DAW A of this year, Marta (...002) teaches, the
-- administrator is ...001 and Raúl Pastor (...119) was a student in 2021/22 only.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

create function pg_temp.sign_in(user_id uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true);
end;
$$;

-- The request to delete the data ------------------------------------------------------------------

select pg_temp.sign_in('10000000-0000-4000-8000-000000000011');
select is(
  (select count(*) from data_deletion_request),
  0::bigint,
  'nobody has asked for it in the seed'
);
select is(request_data_deletion(), now(), 'a student asks for it, with the time of the server');
select is(request_data_deletion(), now(), 'asking again answers the same date');
select is((select count(*) from data_deletion_request), 1::bigint, 'and keeps one request');
select throws_ok(
  $$ insert into data_deletion_request (user_id) values ('10000000-0000-4000-8000-000000000012') $$,
  '42501',
  null,
  'nobody writes the table directly'
);

select pg_temp.sign_in('10000000-0000-4000-8000-000000000012');
select is(
  (select count(*) from data_deletion_request),
  0::bigint,
  'another student does not see it'
);

select pg_temp.sign_in('10000000-0000-4000-8000-000000000002');
select is((select count(*) from data_deletion_request), 0::bigint, 'nor does a teacher');
select is(request_data_deletion(), null, 'and a teacher cannot ask for it');

select pg_temp.sign_in('10000000-0000-4000-8000-000000000001');
select is(
  (select user_id from data_deletion_request),
  '10000000-0000-4000-8000-000000000011'::uuid,
  'the administration sees it'
);

-- The open classes of a student -------------------------------------------------------------------

reset role;
set local role service_role;
select is(
  open_class_count('10000000-0000-4000-8000-000000000011'),
  1,
  'a student of this year is in one open class'
);
select is(
  open_class_count('10000000-0000-4000-8000-000000000119'),
  0,
  'a class of a past year does not count'
);

select * from finish();
rollback;
