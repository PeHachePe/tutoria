-- Step 7.2c · Who reaches the rows of somebody else, table by table (docs/PLAN.md §2.3).
-- The victim is Lucía (...011), a student of Marta (...002) in 1.º DAW A (groups ...001 and ...003,
-- class c...001). The actors: an anonymous visitor; Hugo (...012), her classmate, who shares her
-- groups; Elena (...041), a student of 1.º DAM B; Javier (...003), a teacher with a group in the
-- same class who does not teach her; and the administrator (...001).
--
-- Each cell is measured the same way in every table, as the actor, and always undone:
--   select, update and delete: how many rows of the victim it reads or touches (`no`, `some` or
--     `all`). The update sets every column the client may update to itself, so nothing changes.
--   insert: a copy of a row of the victim, with the columns the client may insert. Postgres checks
--     the policies before the keys and constraints, so a duplicate key also means `yes`.
--   A delete the policies allow but a reference to the row stops (23503) is `in use`.
-- A privilege the role lacks (42501) counts as `no`, like a row the policies hide. The rows of the
-- victim are picked by the database itself and named by their primary key, so the actor needs no
-- access to other tables to find them.
begin;
create extension if not exists pgtap with schema extensions;

-- The rows of somebody else in each table.
create temporary table victim (table_name text primary key, filter text not null);
insert into victim values
  ('app_setting', $$key = 'ai_provider'$$),
  ('app_user', $$id = '10000000-0000-4000-8000-000000000011'$$),
  ('attempt', $$user_id = '10000000-0000-4000-8000-000000000011'$$),
  ('class_block', $$group_id = '20000000-0000-4000-8000-000000000001'$$),
  ('class_group', $$id = '20000000-0000-4000-8000-000000000001'$$),
  ('class_member', $$user_id = '10000000-0000-4000-8000-000000000011'$$),
  ('data_deletion_request', $$user_id = '10000000-0000-4000-8000-000000000011'$$),
  ('general_interaction', $$user_id = '10000000-0000-4000-8000-000000000011'$$),
  ('enrollment', $$user_id = '10000000-0000-4000-8000-000000000011'$$),
  ('exercise', $$id = '40000000-0000-4000-8000-000000000009'$$),
  ('exercise_assignment', $$group_id = '20000000-0000-4000-8000-000000000001'$$),
  ('exercise_subject', $$exercise_id = '40000000-0000-4000-8000-000000000009'$$),
  ('process_event', $$attempt_id in (select id from attempt where user_id = '10000000-0000-4000-8000-000000000011')$$),
  ('school_class', $$id = 'c0000000-0000-4000-8000-000000000001'$$),
  ('staff_request', $$user_id = '10000000-0000-4000-8000-000000000002'$$),
  ('student_request', $$user_id = '10000000-0000-4000-8000-000000000011'$$),
  ('subject', $$id = (select subject_id from class_group where id = '20000000-0000-4000-8000-000000000001')$$),
  ('test', $$exercise_id = '40000000-0000-4000-8000-000000000009'$$),
  ('tutor_interaction', $$attempt_id in (select id from attempt where user_id = '10000000-0000-4000-8000-000000000011')$$),
  ('tutor_pending_query', $$user_id = '10000000-0000-4000-8000-000000000011'$$),
  ('tutor_report', $$user_id = '10000000-0000-4000-8000-000000000011'$$),
  ('user_guide_state', $$user_id = '10000000-0000-4000-8000-000000000011'$$),
  ('user_preferences', $$user_id = '10000000-0000-4000-8000-000000000011'$$);

-- What the seed leaves empty.
insert into staff_request (user_id, kind) values ('10000000-0000-4000-8000-000000000002', 'check');
insert into data_deletion_request (user_id) values ('10000000-0000-4000-8000-000000000011');
insert into student_request (user_id, kind) values ('10000000-0000-4000-8000-000000000011', 'run');
insert into tutor_pending_query (request_id, user_id, calls)
  values (gen_random_uuid(), '10000000-0000-4000-8000-000000000011', '[]');
insert into general_interaction (
  user_id, request_id, student_message, transcript, emotion, intensity, prompt_version, model
) values (
  '10000000-0000-4000-8000-000000000011', gen_random_uuid(), '¿Qué me queda?', 'Te quedan tres.',
  'joy', 2, 'g1', 'test'
);
insert into tutor_report (user_id, conversation, turns, language, app_version, browser) values (
  '10000000-0000-4000-8000-000000000011', 'general', '[{"answer": "Tres."}]', 'es', '0.9.0', 'Firefox'
);
insert into user_guide_state (user_id) values ('10000000-0000-4000-8000-000000000011');
insert into user_preferences (user_id) values ('10000000-0000-4000-8000-000000000011');

-- What each actor may do with the rows of the victim.
create temporary table expected (
  table_name text, operation text,
  anon text, classmate text, other_student text, other_teacher text, admin text,
  primary key (table_name, operation)
);
insert into expected values
  -- table                 operation  anon  classmate other_student other_teacher admin
  ('app_setting',          'select', 'no', 'no',     'no',         'no',         'all'),
  ('app_setting',          'insert', 'no', 'no',     'no',         'no',         'yes'),
  ('app_setting',          'update', 'no', 'no',     'no',         'no',         'all'),
  ('app_setting',          'delete', 'no', 'no',     'no',         'no',         'all'),
  ('app_user',             'select', 'no', 'no',     'no',         'no',         'all'),
  ('app_user',             'insert', 'no', 'no',     'no',         'no',         'no'),
  ('app_user',             'update', 'no', 'no',     'no',         'no',         'no'),
  ('app_user',             'delete', 'no', 'no',     'no',         'no',         'no'),
  ('attempt',              'select', 'no', 'no',     'no',         'no',         'all'),
  ('attempt',              'insert', 'no', 'no',     'no',         'no',         'no'),
  ('attempt',              'update', 'no', 'no',     'no',         'no',         'no'),
  ('attempt',              'delete', 'no', 'no',     'no',         'no',         'no'),
  ('class_block',          'select', 'no', 'some',   'no',         'no',         'all'),
  ('class_block',          'insert', 'no', 'no',     'no',         'no',         'yes'),
  ('class_block',          'update', 'no', 'no',     'no',         'no',         'all'),
  ('class_block',          'delete', 'no', 'no',     'no',         'no',         'some'),
  ('class_group',          'select', 'no', 'all',    'no',         'no',         'all'),
  ('class_group',          'insert', 'no', 'no',     'no',         'no',         'no'),
  ('class_group',          'update', 'no', 'no',     'no',         'no',         'all'),
  ('class_group',          'delete', 'no', 'no',     'no',         'no',         'no'),
  ('class_member',         'select', 'no', 'no',     'no',         'all',        'all'),
  ('class_member',         'insert', 'no', 'no',     'no',         'no',         'no'),
  ('class_member',         'update', 'no', 'no',     'no',         'no',         'no'),
  ('class_member',         'delete', 'no', 'no',     'no',         'no',         'no'),
  -- Only the administration sees who asked for it; it is only written by request_data_deletion() (7.4e)
  ('data_deletion_request', 'select', 'no', 'no',     'no',         'no',         'all'),
  ('data_deletion_request', 'insert', 'no', 'no',     'no',         'no',         'no'),
  ('data_deletion_request', 'update', 'no', 'no',     'no',         'no',         'no'),
  ('data_deletion_request', 'delete', 'no', 'no',     'no',         'no',         'no'),
  ('enrollment',           'select', 'no', 'no',     'no',         'no',         'all'),
  ('enrollment',           'insert', 'no', 'no',     'no',         'no',         'no'),
  ('enrollment',           'update', 'no', 'no',     'no',         'no',         'no'),
  ('enrollment',           'delete', 'no', 'no',     'no',         'no',         'all'),
  -- Only its student reads and deletes it: not their teachers, not the administration (7.4k2, D-140)
  ('general_interaction',  'select', 'no', 'no',     'no',         'no',         'no'),
  ('general_interaction',  'insert', 'no', 'no',     'no',         'no',         'no'),
  ('general_interaction',  'update', 'no', 'no',     'no',         'no',         'no'),
  ('general_interaction',  'delete', 'no', 'no',     'no',         'no',         'no'),
  ('exercise',             'select', 'no', 'all',    'no',         'all',        'all'),
  ('exercise',             'insert', 'no', 'no',     'no',         'no',         'no'),
  ('exercise',             'update', 'no', 'no',     'no',         'no',         'all'),
  ('exercise',             'delete', 'no', 'no',     'no',         'no',         'in use'),
  ('exercise_assignment',  'select', 'no', 'some',   'no',         'no',         'all'),
  ('exercise_assignment',  'insert', 'no', 'no',     'no',         'no',         'yes'),
  ('exercise_assignment',  'update', 'no', 'no',     'no',         'no',         'all'),
  ('exercise_assignment',  'delete', 'no', 'no',     'no',         'no',         'some'),
  ('exercise_subject',     'select', 'no', 'no',     'no',         'all',        'all'),
  ('exercise_subject',     'insert', 'no', 'no',     'no',         'no',         'yes'),
  ('exercise_subject',     'update', 'no', 'no',     'no',         'no',         'no'),
  ('exercise_subject',     'delete', 'no', 'no',     'no',         'no',         'all'),
  ('process_event',        'select', 'no', 'no',     'no',         'no',         'all'),
  ('process_event',        'insert', 'no', 'no',     'no',         'no',         'no'),
  ('process_event',        'update', 'no', 'no',     'no',         'no',         'no'),
  ('process_event',        'delete', 'no', 'no',     'no',         'no',         'no'),
  ('school_class',         'select', 'no', 'all',    'no',         'all',        'all'),
  ('school_class',         'insert', 'no', 'no',     'no',         'no',         'no'),
  ('school_class',         'update', 'no', 'no',     'no',         'no',         'all'),
  ('school_class',         'delete', 'no', 'no',     'no',         'no',         'no'),
  ('staff_request',        'select', 'no', 'no',     'no',         'no',         'no'),
  ('staff_request',        'insert', 'no', 'no',     'no',         'no',         'no'),
  ('staff_request',        'update', 'no', 'no',     'no',         'no',         'no'),
  ('staff_request',        'delete', 'no', 'no',     'no',         'no',         'no'),
  ('student_request',      'select', 'no', 'no',     'no',         'no',         'no'),
  ('student_request',      'insert', 'no', 'no',     'no',         'no',         'no'),
  ('student_request',      'update', 'no', 'no',     'no',         'no',         'no'),
  ('student_request',      'delete', 'no', 'no',     'no',         'no',         'no'),
  ('subject',              'select', 'no', 'all',    'all',        'all',        'all'),
  ('subject',              'insert', 'no', 'no',     'no',         'no',         'yes'),
  ('subject',              'update', 'no', 'no',     'no',         'no',         'all'),
  ('subject',              'delete', 'no', 'no',     'no',         'no',         'in use'),
  ('test',                 'select', 'no', 'some',   'no',         'all',        'all'),
  ('test',                 'insert', 'no', 'no',     'no',         'no',         'yes'),
  ('test',                 'update', 'no', 'no',     'no',         'no',         'all'),
  ('test',                 'delete', 'no', 'no',     'no',         'no',         'all'),
  ('tutor_interaction',    'select', 'no', 'no',     'no',         'no',         'all'),
  ('tutor_interaction',    'insert', 'no', 'no',     'no',         'no',         'no'),
  ('tutor_interaction',    'update', 'no', 'no',     'no',         'no',         'no'),
  ('tutor_interaction',    'delete', 'no', 'no',     'no',         'no',         'no'),
  ('tutor_pending_query',  'select', 'no', 'no',     'no',         'no',         'no'),
  ('tutor_pending_query',  'insert', 'no', 'no',     'no',         'no',         'no'),
  ('tutor_pending_query',  'update', 'no', 'no',     'no',         'no',         'no'),
  ('tutor_pending_query',  'delete', 'no', 'no',     'no',         'no',         'no'),
  ('tutor_report',         'select', 'no', 'no',     'no',         'no',         'all'),
  ('tutor_report',         'insert', 'no', 'no',     'no',         'no',         'no'),
  ('tutor_report',         'update', 'no', 'no',     'no',         'no',         'no'),
  ('tutor_report',         'delete', 'no', 'no',     'no',         'no',         'no'),
  ('user_guide_state',     'select', 'no', 'no',     'no',         'no',         'no'),
  ('user_guide_state',     'insert', 'no', 'no',     'no',         'no',         'no'),
  ('user_guide_state',     'update', 'no', 'no',     'no',         'no',         'no'),
  ('user_guide_state',     'delete', 'no', 'no',     'no',         'no',         'no'),
  ('user_preferences',     'select', 'no', 'no',     'no',         'no',         'no'),
  ('user_preferences',     'insert', 'no', 'no',     'no',         'no',         'no'),
  ('user_preferences',     'update', 'no', 'no',     'no',         'no',         'no'),
  ('user_preferences',     'delete', 'no', 'no',     'no',         'no',         'no');

-- The tables of `public`.
create temporary view public_table as
  select c.relname::text as table_name from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p');

select plan(6 + (select count(*)::int from expected));

-- An actor, with no session for the anonymous visitor.
create function pg_temp.act_as(actor uuid) returns void language plpgsql as $$
begin
  perform set_config('role', case when actor is null then 'anon' else 'authenticated' end, true);
  perform set_config(
    'request.jwt.claims',
    case when actor is null then '{"role":"anon"}'
      else json_build_object('sub', actor, 'role', 'authenticated')::text end,
    true
  );
end;
$$;

-- The rows of the victim in a table, seen by the database itself.
create function pg_temp.victim_rows(target text) returns jsonb language plpgsql as $$
declare
  found jsonb;
begin
  execute format('select coalesce(jsonb_agg(to_jsonb(t)), ''[]'') from public.%I t where %s',
    target, (select filter from victim where table_name = target)) into found;
  return found;
end;
$$;

-- The same rows named by their primary key, for the actor.
create function pg_temp.victim_filter(target text) returns text language sql as $$
  with key as (
    select string_agg(format('%I', a.attname), ', ' order by array_position(i.indkey, a.attnum)) as columns
    from pg_index i
    join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
    where i.indrelid = ('public.' || quote_ident(target))::regclass and i.indisprimary
  )
  select format('(%1$s) in (select %1$s from jsonb_populate_recordset(null::public.%2$I, %3$L))',
    key.columns, target, pg_temp.victim_rows(target))
  from key;
$$;

-- The columns of a table the client may insert or update, or all of them if none.
create function pg_temp.client_columns(target text, privilege text) returns text[] language sql as $$
  select coalesce(
    nullif(array(
      select a.attname::text from pg_attribute a
      where a.attrelid = ('public.' || quote_ident(target))::regclass and a.attnum > 0
        and not a.attisdropped and a.attgenerated = '' and a.attidentity <> 'a'
        and has_column_privilege('authenticated', a.attrelid, a.attnum, privilege)
      order by a.attnum
    ), '{}'),
    array(
      select a.attname::text from pg_attribute a
      where a.attrelid = ('public.' || quote_ident(target))::regclass and a.attnum > 0
        and not a.attisdropped and a.attgenerated = '' and a.attidentity <> 'a'
      order by a.attnum
    )
  );
$$;

-- What an actor manages to do with the rows of the victim. Everything it does is undone.
create function pg_temp.outcome(actor uuid, target text, operation text) returns text
language plpgsql as $$
declare
  filter text := pg_temp.victim_filter(target);
  total bigint := jsonb_array_length(pg_temp.victim_rows(target));
  columns text[];
  statement text;
  copy jsonb;
  touched bigint;
begin
  if operation = 'select' then
    statement := format('select count(*) from public.%I where %s', target, filter);
  elsif operation = 'update' then
    columns := pg_temp.client_columns(target, 'update');
    statement := format('update public.%I set %s where %s', target,
      (select string_agg(format('%1$I = %1$I', c), ', ') from unnest(columns) c), filter);
  elsif operation = 'delete' then
    statement := format('delete from public.%I where %s', target, filter);
  else
    columns := pg_temp.client_columns(target, 'insert');
    copy := pg_temp.victim_rows(target) -> 0;
    statement := format('insert into public.%1$I (%2$s) select %2$s from jsonb_populate_record(null::public.%1$I, %3$L)',
      target, (select string_agg(format('%I', c), ', ') from unnest(columns) c), copy);
  end if;

  begin
    perform pg_temp.act_as(actor);
    if operation = 'select' then
      execute statement into touched;
    else
      execute statement;
      get diagnostics touched = row_count;
    end if;
    raise exception using errcode = 'TUNDO';
  exception
    when sqlstate 'TUNDO' then null;
    when insufficient_privilege then touched := 0;
    -- The policies let the rows through; only a key, a constraint or a reference stopped them.
    when integrity_constraint_violation then
      if operation = 'insert' then
        touched := 1;
      elsif operation = 'delete' and sqlstate = '23503' then
        return 'in use';
      else
        return format('error %s: %s', sqlstate, sqlerrm);
      end if;
    when others then
      return format('error %s: %s', sqlstate, sqlerrm);
  end;

  if operation = 'insert' then
    return case when touched > 0 then 'yes' else 'no' end;
  end if;
  return case when touched = 0 then 'no' when touched = total then 'all' else 'some' end;
end;
$$;

-- General tests
select is_empty(
  $$ select c.relname from pg_class c
     where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p', 'v', 'm', 'f')
       and not (c.relkind in ('r', 'p') and c.relrowsecurity) $$,
  'every relation of public is a table with row level security (a view would skip it)'
);
select is_empty(
  $$ select c.relname from pg_class c
     where c.relnamespace = 'public'::regnamespace and (
       -- `case` keeps the planner from asking about an index as if it were a sequence
       case when c.relkind = 'S' then has_sequence_privilege('anon', c.oid, 'usage, select, update') end
       or (c.relkind <> 'S' and c.relkind in ('r', 'p', 'v', 'm', 'f') and (
         has_table_privilege('anon', c.oid,
           'select, insert, update, delete, truncate, references, trigger, maintain')
         or has_any_column_privilege('anon', c.oid, 'select, insert, update, references')))) $$,
  'an anonymous visitor has no privilege on any table, column or sequence'
);
select is_empty(
  $$ select c.relname from pg_class c
     where c.relnamespace = 'public'::regnamespace
       and case when c.relkind = 'S'
         then has_sequence_privilege('authenticated', c.oid, 'usage, select, update') end $$,
  'nor a signed-in user on any sequence: only the server numbers rows (D-109)'
);
select set_eq(
  $$ select table_name from victim $$,
  $$ select table_name from public_table $$,
  'every table of public has its victim'
);
select is_empty(
  $$ select table_name from victim where pg_temp.victim_rows(table_name) = '[]' $$,
  'and none is empty, so the matrix tests something'
);
select set_eq(
  $$ select table_name, operation from expected $$,
  $$ select table_name, operation from public_table
     cross join unnest(array['select', 'insert', 'update', 'delete']) operation $$,
  'every table of public is in the matrix, with its four operations'
);

-- The matrix
select is(
  array[
    pg_temp.outcome(null, table_name, operation),
    pg_temp.outcome('10000000-0000-4000-8000-000000000012', table_name, operation),
    pg_temp.outcome('10000000-0000-4000-8000-000000000041', table_name, operation),
    pg_temp.outcome('10000000-0000-4000-8000-000000000003', table_name, operation),
    pg_temp.outcome('10000000-0000-4000-8000-000000000001', table_name, operation)
  ],
  array[anon, classmate, other_student, other_teacher, admin],
  format('%s · %s (anon, classmate, other student, other teacher, admin)', table_name, operation)
)
from expected
order by table_name, array_position(array['select', 'insert', 'update', 'delete'], operation);

select * from finish();
rollback;
