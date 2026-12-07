import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';

import { provideSnackBarDefaults, SNACK_BAR_DURATION_MS } from './snack-bar-defaults';

describe('provideSnackBarDefaults', () => {
  afterEach(() => vi.useRealTimers());

  it('closes every notice once it has been read, also those with «Deshacer»', async () => {
    vi.useFakeTimers();
    // At the root, as app.config.ts provides it: also for a root service
    TestBed.configureTestingModule({ providers: [provideSnackBarDefaults()] });
    const ref = TestBed.inject(MatSnackBar).open('Ejercicio archivado', 'Deshacer');
    let dismissed = false;
    ref.afterDismissed().subscribe(() => (dismissed = true));

    await vi.advanceTimersByTimeAsync(SNACK_BAR_DURATION_MS - 100);
    expect(dismissed).toBe(false);
    await vi.advanceTimersByTimeAsync(1000);
    expect(dismissed).toBe(true);
  });
});
