import { inject, Service } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { firstValueFrom } from 'rxjs';

import { ChangePasswordDialog } from './change-password-dialog';

/**
 * Opens the dialog to change one's own password (7.4h2) and confirms it once changed: from the
 * user menu of every profile and from the settings of the student.
 */
@Service()
export class ChangePassword {
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  async open(): Promise<void> {
    const ref = this.dialog.open<ChangePasswordDialog, undefined, boolean>(ChangePasswordDialog);
    if (await firstValueFrom(ref.afterClosed())) {
      this.snackBar.open($localize`:@@changePassword.done:Contraseña cambiada`);
    }
  }
}
