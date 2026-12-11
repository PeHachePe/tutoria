import {
  FunctionsFetchError,
  FunctionsHttpError,
  FunctionsRelayError,
} from '@supabase/supabase-js';

import { DataError, type DataErrorKind } from '../data-error';
import { TUTOR_OFF_HEADER } from '../tutor/tutor-contract';

/** What a failure of supabase-js carries, from PostgREST or from Auth. */
export interface SupabaseFailure {
  readonly message: string;
  /** SQLSTATE or PostgREST code (`P0002`, `PGRST116`) or Auth code (`invalid_credentials`). */
  readonly code?: string;
  /** HTTP status; 0 when the request never got an answer. */
  readonly status?: number;
}

/** The codes that say more than their status. */
const KIND_OF_CODE: Readonly<Record<string, DataErrorKind>> = {
  // Raised by the RPCs (20261110100200_attempt_workflow.sql)
  P0002: 'not_found',
  P0001: 'invalid',
  // `.single()` found no row: it does not exist or the RLS hides it
  PGRST116: 'not_found',
  // A malformed id, as in a link typed by hand: there is nothing with that id
  '22P02': 'not_found',
  // Unique, foreign key and check violations
  '23505': 'invalid',
  '23503': 'invalid',
  '23514': 'invalid',
  // A value an RPC does not accept, such as a new order without every row (reorder_blocks)
  '22023': 'invalid',
  // A write that starts from what is no longer saved, as an order read in another tab (D-111):
  // `PT409`, not `40001`, which PostgREST would retry for ever (7.4g5a)
  PT409: 'conflict',
  // Past the reports of a day (report_tutor_problem, 7.4k5)
  '53400': 'rate_limited',
  // The RLS or the column privileges reject the write
  '42501': 'forbidden',
  // Auth: a disabled account, which Auth tells before checking the password (D-041)
  user_banned: 'forbidden',
  // Auth: wrong credentials or a session that cannot be renewed
  invalid_credentials: 'unauthorized',
  session_not_found: 'unauthorized',
  refresh_token_not_found: 'unauthorized',
  bad_jwt: 'unauthorized',
  over_request_rate_limit: 'rate_limited',
};

/** The kind of each status without a known code; anything else is `unknown`. */
const KIND_OF_STATUS: Readonly<Record<number, DataErrorKind>> = {
  0: 'network',
  400: 'invalid',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not_found',
  409: 'invalid',
  // An Edge Function did not read a body past its limit (`readJson()`)
  413: 'invalid',
  422: 'invalid',
  429: 'rate_limited',
  502: 'unavailable',
  503: 'unavailable',
  504: 'unavailable',
  // An Edge Function went over its CPU time or memory (WORKER_LIMIT)
  546: 'unavailable',
};

/** Translates a failure of Supabase into the only error the data services throw (4.2). */
export function toDataError(failure: SupabaseFailure, retryAfterSeconds?: number): DataError {
  const kind =
    (failure.code && KIND_OF_CODE[failure.code]) ||
    (failure.status !== undefined && KIND_OF_STATUS[failure.status]) ||
    'unknown';
  return new DataError(kind, failure.message, { cause: failure, retryAfterSeconds });
}

/**
 * Translates a failure of `functions.invoke()`: by the status the Edge Function answered with
 * (`_shared/http.ts`), with how long to wait if it set a limit, or `network` without an answer. The
 * relay fails when the function does not exist or cannot start.
 */
export function toFunctionDataError(error: Error): DataError {
  if (error instanceof FunctionsHttpError) {
    const response = error.context as Response;
    // The tutor is off for an exam: a state of the app, not an error (D-150)
    if (response.headers.get(TUTOR_OFF_HEADER)) {
      return new DataError('tutor_off', error.message, { cause: error });
    }
    const retryAfter = Number(response.headers.get('Retry-After'));
    return toDataError(
      { message: error.message, status: response.status },
      retryAfter > 0 ? retryAfter : undefined,
    );
  }
  if (error instanceof FunctionsFetchError)
    return toDataError({ message: error.message, status: 0 });
  if (error instanceof FunctionsRelayError) {
    return new DataError('unavailable', error.message, { cause: error });
  }
  return toDataError({ message: error.message });
}

/** An answer of PostgREST: its data, or its error with the HTTP status. */
export interface PostgrestAnswer {
  readonly data: unknown;
  readonly error: Omit<SupabaseFailure, 'status'> | null;
  readonly status: number;
}

/** The data of an answer of PostgREST that must bring some, or its DataError. */
export function unwrap<Answer extends PostgrestAnswer>(
  answer: Answer,
): NonNullable<Answer['data']> {
  check(answer);
  return answer.data as NonNullable<Answer['data']>;
}

/** Throws the DataError of an answer of PostgREST with an error, for the writes without data. */
export function check(answer: PostgrestAnswer): void {
  if (answer.error) throw toDataError({ ...answer.error, status: answer.status });
}
