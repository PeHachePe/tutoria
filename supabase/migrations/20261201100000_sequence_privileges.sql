-- Step 7.2c · The sequences of `public`, like its tables and functions, start from nothing (D-109).
-- Supabase grants every new sequence to `anon` and `authenticated` by default, and the migration of
-- the policies (2.1) only revoked tables and functions, because there were no sequences yet. The two
-- of today number `staff_request` and `student_request`, which only the server writes, so anybody,
-- even without signing in, could advance or read them. The RLS matrix of 7.2c found it.

revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
