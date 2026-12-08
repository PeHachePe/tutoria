-- Step 7.4i2 · The exam mode (D-150): the teacher switches the tutor off in a group and on again.
-- While any group of an open class of a student is in exam mode, none of the student's tutors
-- answers: neither that of an exercise, of any subject, nor the general conversation of the mascot
-- (D-137), so the exam has no tutor to ask from another subject. A group of a closed class does not
-- count: nobody could switch it back on.
alter table public.class_group add column exam_mode boolean not null default false;

-- The policy «Teachers change their open groups; admins, any open one and its teacher» already
-- limits the rows; this is the column.
grant update (exam_mode) on public.class_group to authenticated;

-- The students learn at once that the tutor is off or on again; the RLS filters the rows.
alter publication supabase_realtime add table public.class_group;

-- The groups in exam mode of a student, of open classes.
create function public.exam_groups_of(target_user_id uuid)
returns setof public.class_group
language sql
stable
security definer
set search_path = ''
as $$
  select g.* from public.class_group g
  join public.enrollment e on e.group_id = g.id
  where e.user_id = target_user_id and g.exam_mode and public.is_open_group(g.id);
$$;

revoke execute on function public.exam_groups_of(uuid) from public, anon, authenticated;
grant execute on function public.exam_groups_of(uuid) to service_role;

-- The same, for the session: what the student area reads to switch its tutors off.
create function public.my_exam_groups()
returns setof public.class_group
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.exam_groups_of((select auth.uid()));
$$;

revoke execute on function public.my_exam_groups() from public, anon;
grant execute on function public.my_exam_groups() to authenticated;

-- «Grupos y matrícula» reads its groups with `class_overview()`: it says which are in exam mode, for
-- the item of their menu and the mark of their column. A new column changes the result: drop it.
drop function public.class_overview();

create function public.class_overview()
returns table (
  group_id uuid,
  class_id uuid,
  subject_id uuid,
  label text,
  teacher_id uuid,
  teacher_name text,
  student_count integer,
  is_started boolean,
  is_mine boolean,
  exam_mode boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, g.class_id, g.subject_id, g.label, g.teacher_id, u.name,
    (select count(*)::integer from public.enrollment e where e.group_id = g.id),
    public.is_started_group(g.id),
    public.is_admin() or public.teaches_group(g.id),
    g.exam_mode
  from public.class_group g
  join public.app_user u on u.id = g.teacher_id
  where public.manages_class(g.class_id);
$$;

revoke execute on function public.class_overview() from public, anon;
grant execute on function public.class_overview() to authenticated;
