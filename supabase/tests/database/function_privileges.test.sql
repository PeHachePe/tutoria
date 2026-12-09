-- Security review · Who runs the functions of `public` (docs/PLAN.md §2.3, D-062): nobody without
-- signing in, and a signed-in user only those of this list. Postgres lets anybody execute a new
-- function, so every migration revokes it: this fails if one forgets, or grants one more.
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

select is_empty(
  $$ select p.oid::regprocedure from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and has_function_privilege('anon', p.oid, 'execute') $$,
  'an anonymous visitor cannot execute any function'
);

select set_eq(
  $$ select p.proname::text from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and has_function_privilege('authenticated', p.oid, 'execute') $$,
  array[
    -- Helpers of the policies and of the checks of the tables
    'current_app_role', 'is_admin', 'is_staff', 'teaches_group', 'teaches_student',
    'teaches_assignment', 'is_enrolled', 'is_assigned_to_me', 'is_assigned_by_others',
    'is_visible_assignment', 'can_open_assignment', 'can_read_attempt', 'owns_attempt', 'can_record_event',
    'can_edit_exercise', 'is_started_assignment', 'is_started_block', 'is_browser_event',
    'is_valid_exercise_translations', 'is_valid_text_translations', 'are_valid_parameters',
    'is_valid_ai_provider', 'is_started_group', 'is_active_student', 'is_active_teacher',
    'teaches_class', 'manages_class', 'studies_in_class', 'is_empty_class', 'current_school_year',
    'is_open_class', 'is_open_group',
    -- What the app calls
    'open_attempt', 'retry_attempt', 'submit_attempt', 'hidden_test_count', 'save_exercise',
    'exercise_student_counts', 'assignment_student_counts', 'create_block', 'assign_exercises',
    'reorder_blocks', 'reorder_assignments', 'move_assignment', 'group_work_stats',
    'group_deadline_stats', 'group_student_attempts', 'search_students', 'enroll_students', 'copy_blocks', 'create_class',
    'add_class_group', 'duplicate_class', 'managed_classes', 'class_overview', 'class_roster',
    'search_class_students', 'enroll_class_members', 'remove_class_member', 'class_candidates',
    'match_students', 'school_classes', 'reopen_class', 'set_class_outcomes', 'finished_students',
    'request_data_deletion', 'my_group_teachers', 'my_tutor_requests', 'report_tutor_problem',
    'review_tutor_report', 'my_exam_groups'
  ],
  'a signed-in user executes the helpers of the policies and the functions of the app, no other'
);

select * from finish();
rollback;
