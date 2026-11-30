import type { FieldTree } from '@angular/forms/signals';

import { focusFirstError } from './focus-first-error';

/** A form whose error summary has a field for each focus given, in that order. */
function formWithErrors(...focuses: (() => void)[]): FieldTree<unknown> {
  const errorSummary = () =>
    focuses.map((focusBoundControl) => ({ fieldTree: () => ({ focusBoundControl }) }));
  return (() => ({ errorSummary })) as unknown as FieldTree<unknown>;
}

describe('focusFirstError', () => {
  it('takes the focus to the first field with an error, and only to it', () => {
    const first = vi.fn();
    const second = vi.fn();

    focusFirstError(formWithErrors(first, second));

    expect(first).toHaveBeenCalledOnce();
    expect(second).not.toHaveBeenCalled();
  });

  it('does nothing without errors', () => {
    expect(() => focusFirstError(formWithErrors())).not.toThrow();
  });
});
