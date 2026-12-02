-- Step 7.4e · The open classes of a student tie their role too (D-072).
-- A student in an open class (of this year or reopened) is in its list, and its new groups take
-- them, even in none of its groups yet: changing their role would leave a teacher or an
-- administrator in the list of a class. The Edge Function `admin-users` counts them with the groups
-- taught and the enrollments before changing a role. A class of a past year does not count: its
-- students are history, and one who finished may still become a teacher.
create function public.open_class_count(target_user_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select count(*)::integer
  from public.class_member
  where user_id = target_user_id and public.is_open_class(class_id);
$$;

-- Only the Edge Function, with `service_role`, which bypasses RLS: nobody else counts others' classes.
revoke execute on function public.open_class_count(uuid) from public, anon, authenticated;
grant execute on function public.open_class_count(uuid) to service_role;
