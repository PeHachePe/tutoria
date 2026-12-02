import type { RunResult } from '../../../data/attempt';
import type { LineMark } from '../../../shared/code-editor/line-mark';

/**
 * The lines of the student's code where the last run failed with an error (2.4): where it did not
 * load or, else, where each visible example threw, once each. Hidden checks do not mark: the
 * student does not see their error. Only the line, never a note: the results say what happened.
 */
export function errorMarks({ results, loadError }: RunResult): LineMark[] {
  const lines =
    loadError !== undefined
      ? [loadError.line]
      : results.filter((result) => result.input !== undefined).map((result) => result.line);
  return [...new Set(lines)]
    .filter((line) => line !== undefined)
    .map((line) => ({ line, kind: 'error' }));
}
