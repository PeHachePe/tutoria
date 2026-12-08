import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';

import { DataError } from '../data/data-error';
import { switchExamMode } from './exam-mode-switch';

describe('switchExamMode (D-150)', () => {
  function snackBar(dismissedByAction: boolean) {
    const open = vi.fn(() => ({ afterDismissed: () => of({ dismissedByAction }) }));
    return { snackBar: { open } as unknown as MatSnackBar, open };
  }

  it('switches it and says what it means, without undoing it when the notice just goes', async () => {
    const { snackBar: bar, open } = snackBar(false);
    const change = vi.fn(() => Promise.resolve());

    await switchExamMode(bar, change, true, '1.º DAW A');

    expect(change.mock.calls).toEqual([[true]]);
    expect(open).toHaveBeenCalledWith(
      'Modo examen en 1.º DAW A: sus alumnos no tienen tutor ni mascota.',
      'Deshacer',
    );
  });

  it('says the change failed, with nothing to undo', async () => {
    const { snackBar: bar, open } = snackBar(false);

    await switchExamMode(bar, () => Promise.reject(new DataError('network')), false, '1.º DAW A');

    expect(open).toHaveBeenCalledOnce();
    expect(open.mock.calls[0]).toHaveLength(1);
  });

  it('says it when undoing fails', async () => {
    const { snackBar: bar, open } = snackBar(true);
    const change = vi
      .fn<(on: boolean) => Promise<void>>()
      .mockResolvedValueOnce()
      .mockRejectedValueOnce(new DataError('network'));

    await switchExamMode(bar, change, false, '1.º DAW A');

    expect(change.mock.calls).toEqual([[false], [true]]);
    expect(open).toHaveBeenNthCalledWith(
      1,
      'Modo examen desactivado en 1.º DAW A: el tutor vuelve a responder.',
      'Deshacer',
    );
    expect(open).toHaveBeenCalledTimes(2);
  });
});
