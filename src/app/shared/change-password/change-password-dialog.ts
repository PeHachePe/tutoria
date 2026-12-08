import { Component, inject, signal } from '@angular/core';
import { form, FormRoot } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import {
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';

import { provideFormFieldDefaults } from '../../core/form-field-defaults';
import { AuthService } from '../../data/auth-service';
import { focusFirstError } from '../focus-first-error';
import { ChangePasswordFields } from './change-password-fields';
import {
  changePasswordFailure,
  changePasswordSchema,
  EMPTY_CHANGE_PASSWORD,
} from './change-password-form';

/**
 * Each user changes their own password (7.4h2, D-128), giving the current one first, so a computer
 * left signed in is not enough to take the account. The other sessions stay open. Closes with true
 * once changed.
 */
@Component({
  selector: 'app-change-password-dialog',
  imports: [
    FormRoot,
    ChangePasswordFields,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatButton,
  ],
  providers: [provideFormFieldDefaults()],
  template: `
    <h2 mat-dialog-title i18n="@@changePassword.title">Cambiar la contraseña</h2>
    <form [formRoot]="passwordForm">
      <mat-dialog-content>
        <div class="flex flex-col gap-3 app-form-dialog">
          <app-change-password-fields [field]="passwordForm" />
          @if (failure(); as message) {
            <p class="text-body-medium text-error" role="alert">{{ message }}</p>
          }
        </div>
      </mat-dialog-content>
      <mat-dialog-actions>
        <button matButton type="button" mat-dialog-close i18n="@@passwordDialog.cancel">
          Cancelar
        </button>
        <button matButton="filled" type="submit" [disabled]="passwordForm().submitting()">
          @if (passwordForm().submitting()) {
            <span i18n="@@passwordDialog.saving">Guardando…</span>
          } @else {
            <span i18n="@@changePassword.save">Cambiar la contraseña</span>
          }
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class ChangePasswordDialog {
  private readonly auth = inject(AuthService);
  private readonly ref = inject<MatDialogRef<ChangePasswordDialog, boolean>>(MatDialogRef);

  protected readonly failure = signal<string | null>(null);

  protected readonly passwordForm = form(signal(EMPTY_CHANGE_PASSWORD), changePasswordSchema, {
    submission: {
      onInvalid: focusFirstError,
      action: async (field) => {
        this.failure.set(null);
        const { current, next } = field().value();
        try {
          await this.auth.changePassword(current, next);
          this.ref.close(true);
        } catch (error) {
          this.failure.set(changePasswordFailure(error));
        }
        return undefined;
      },
    },
  });
}
