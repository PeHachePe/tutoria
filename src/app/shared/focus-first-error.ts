import type { FieldTree } from '@angular/forms/signals';

/**
 * The `onInvalid` of a form's submission: takes the focus to the first field with an error, as the
 * login does, so a keyboard or screen reader user lands where the problem is instead of staying on
 * the button (WCAG 3.3.1, step 7.1c1).
 */
export function focusFirstError<T>(field: FieldTree<T>): void {
  field().errorSummary()[0]?.fieldTree().focusBoundControl();
}
