// The limits of the code of a student, the same in the Edge Function `execute` (QuickJS, D-042), in
// the mock runner (a Worker, 4.3) and in the workspace: one place, so they cannot drift apart
// (docs/PLAN.md §2.10, «Límites»).

/**
 * Far above any solution of a beginner: a longer code is not a solution. The table takes no more
 * (`attempt_current_code_length`), and JavaScript counts UTF-16 units, never fewer than the
 * characters Postgres counts: what passes here, the table takes.
 */
export const MAX_CODE_LENGTH = 50_000;

/** Time of each test; then it times out and the next one starts. */
export const TEST_TIME_LIMIT_MS = 250;

/**
 * Time of the whole run, loading the code included; then the pending tests time out. Well below the
 * CPU time Supabase gives a request (2 s), so the platform never ends the function.
 */
export const RUN_TIME_LIMIT_MS = 1000;

/** Whether the code is longer than the server takes: it can be neither saved nor run. */
export function isCodeTooLong(code: string): boolean {
  return code.length > MAX_CODE_LENGTH;
}
