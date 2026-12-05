import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of } from 'rxjs';

import { ChangePassword } from './change-password';
import { ChangePasswordDialog } from './change-password-dialog';

describe('ChangePassword', () => {
  function create(changed: boolean | undefined) {
    const open = vi.fn(() => ({ afterClosed: () => of(changed) }));
    const snack = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: MatDialog, useValue: { open } },
        { provide: MatSnackBar, useValue: { open: snack } },
      ],
    });
    return { service: TestBed.inject(ChangePassword), open, snack };
  }

  it('opens the dialog and confirms the change', async () => {
    const { service, open, snack } = create(true);

    await service.open();

    expect(open).toHaveBeenCalledWith(ChangePasswordDialog);
    expect(snack).toHaveBeenCalledWith('Contraseña cambiada');
  });

  it('says nothing when the dialog is cancelled', async () => {
    const { service, snack } = create(undefined);

    await service.open();

    expect(snack).not.toHaveBeenCalled();
  });
});
