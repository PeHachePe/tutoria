-- Step 7.4h3 · «Llamar al profesor»: the student calls the teacher from the workspace, with why,
-- and may take it back. Two more events of the browser (§2.8). On their own: a value added to an
-- enum cannot be used in the transaction that adds it, and the next migration uses them.
alter type public.process_event_type add value 'help_requested';
alter type public.process_event_type add value 'help_cancelled';
