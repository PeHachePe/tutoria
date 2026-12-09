-- Step 7.4i4 · «¿Te ha ayudado?» (D-152): the student says whether an answer of the tutor helped
-- them, and nobody else does. The teachers read it as formative data; they never write it.
-- Seed: Lucía (...011) asked a question in her attempt ...005 (interaction ...0001); Hugo (...012)
-- climbed the three hint levels in his attempt ...010, which he submitted (interactions ...0004 to
-- ...0006). Marta (...002) teaches their group; ...001 is the administration.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

create function pg_temp.sign_in(user_id uuid) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true);
end;
$$;

create function pg_temp.changed_rows(statement text) returns bigint language plpgsql as $$
declare
  changed bigint;
begin
  execute statement;
  get diagnostics changed = row_count;
  return changed;
end;
$$;

create function pg_temp.rating(interaction uuid) returns boolean language sql as $$
  select helpful from public.tutor_interaction where id = interaction;
$$;

select is(
  pg_temp.rating('80000000-0000-4000-8000-000000000001'),
  null,
  'an answer of the tutor starts without a rating'
);

-- Lucía, the student of the attempt
select pg_temp.sign_in('10000000-0000-4000-8000-000000000011');
select is(
  pg_temp.changed_rows($$ update tutor_interaction set helpful = true
                          where id = '80000000-0000-4000-8000-000000000001' $$),
  1::bigint,
  'the student says that an answer of her attempt helped her'
);
select is(
  pg_temp.rating('80000000-0000-4000-8000-000000000001'),
  true,
  'and the rating is kept with the interaction'
);
select is(
  pg_temp.changed_rows($$ update tutor_interaction set helpful = false
                          where id = '80000000-0000-4000-8000-000000000001' $$),
  1::bigint,
  'she may change her mind'
);
select is(
  pg_temp.changed_rows($$ update tutor_interaction set helpful = null
                          where id = '80000000-0000-4000-8000-000000000001' $$),
  1::bigint,
  'and take the rating back'
);
select throws_ok(
  $$ update tutor_interaction set transcript = 'La solución es…'
     where id = '80000000-0000-4000-8000-000000000001' $$,
  '42501', null,
  'but nothing else of the interaction, which only the server writes'
);
select is(
  pg_temp.changed_rows($$ update tutor_interaction set helpful = false
                          where id = '80000000-0000-4000-8000-000000000004' $$),
  0::bigint,
  'nor the answers of a classmate'
);

-- Hugo, in an attempt he already submitted: reviewing it, he may still say what helped
select pg_temp.sign_in('10000000-0000-4000-8000-000000000012');
select is(
  pg_temp.changed_rows($$ update tutor_interaction set helpful = true
                          where id = '80000000-0000-4000-8000-000000000006' $$),
  1::bigint,
  'a submitted attempt gets no more help, but its answers can still be rated'
);

-- Marta, who teaches their group
select pg_temp.sign_in('10000000-0000-4000-8000-000000000002');
select isnt_empty(
  $$ select helpful from tutor_interaction where id = '80000000-0000-4000-8000-000000000001' $$,
  'the teacher reads the answers of her students'
);
select is(
  pg_temp.changed_rows($$ update tutor_interaction set helpful = true
                          where id = '80000000-0000-4000-8000-000000000001' $$),
  0::bigint,
  'but she never rates them'
);

-- The administration
select pg_temp.sign_in('10000000-0000-4000-8000-000000000001');
select is(
  pg_temp.changed_rows($$ update tutor_interaction set helpful = true
                          where id = '80000000-0000-4000-8000-000000000001' $$),
  0::bigint,
  'and neither does the administration'
);

select * from finish();
rollback;
