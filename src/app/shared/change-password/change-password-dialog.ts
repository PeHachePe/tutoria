import { Component, inject, signal } from '@angular/core';
import {
  form,
  FormField,
  FormRoot,
  maxLength,
  minLength,
  required,
  type SchemaPathTree,
  validate,
} from '@angular/forms/signals';
import { MatButton, MatIconButton } from '@angular/material/button';
import {
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatError, MatFormField, MatHint, MatLabel, MatSuffix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';

import { provideFormFieldDefaults } from '../../core/form-field-defaults';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '../../data/admin/user-rules';
import { AuthService } from '../../data/auth-service';
import { DataError } from '../../data/data-error';
import { focusFirstError } from '../focus-first-error';

interface ChangePasswordModel {
  readonly current: string;
  readonly next: string;
  readonly repeated: string;
}

const EMPTY: ChangePasswordModel = { current: '', next: '', repeated: '' };

function changePasswordSchema(path: SchemaPathTree<ChangePasswordModel>): void {
  required(path.current, {
    message: $localize`:@@changePassword.error.current:Escribe tu contraseña actual`,
  });
  required(path.next, {
    message: $localize`:@@changePassword.error.next:Escribe la contraseña nueva`,
  });
  minLength(path.next, MIN_PASSWORD_LENGTH, {
    message: $localize`:@@userForm.error.passwordShort:Al menos ${MIN_PASSWORD_LENGTH}:min: caracteres`,
  });
  maxLength(path.next, MAX_PASSWORD_LENGTH, {
    message: $localize`:@@userForm.error.passwordLong:Como mucho ${MAX_PASSWORD_LENGTH}:max: caracteres`,
  });
  validate(path.next, ({ value, valueOf }) =>
    value() !== '' && value() === valueOf(path.current)
      ? {
          kind: 'same',
          message: $localize`:@@changePassword.error.same:La nueva tiene que ser distinta de la actual`,
        }
      : null,
  );
  required(path.repeated, {
    message: $localize`:@@changePassword.error.repeated:Repite la contraseña nueva`,
  });
  validate(path.repeated, ({ value, valueOf }) =>
    value() !== '' && value() !== valueOf(path.next)
      ? {
          kind: 'mismatch',
          message: $localize`:@@changePassword.error.mismatch:No coincide con la nueva`,
        }
      : null,
  );
}

/** Why the server did not change it, for the message under the form. */
function failureMessage(error: unknown): string {
  switch (error instanceof DataError ? error.kind : 'unknown') {
    case 'unauthorized':
      return $localize`:@@changePassword.failure.current:La contraseña actual no es correcta.`;
    case 'invalid':
      return $localize`:@@changePassword.failure.invalid:Esa contraseña no se admite: prueba con otra con menos tildes o emojis.`;
    case 'rate_limited':
      return $localize`:@@changePassword.failure.rateLimited:Demasiados intentos seguidos. Espera un poco y vuelve a probar.`;
    case 'network':
      return $localize`:@@users.error.network:Sin conexión: comprueba la red e inténtalo de nuevo.`;
    default:
      return $localize`:@@users.error.generic:No se ha podido guardar. Inténtalo de nuevo.`;
  }
}

/**
 * Each user changes their own password (7.4h2, D-128), giving the current one first, so a computer
 * left signed in is not enough to take the account. The other sessions stay open. Closes with true
 * once changed.
 */
@Component({
  selector: 'app-change-password-dialog',
  imports: [
    FormRoot,
    FormField,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatButton,
    MatIconButton,
    MatFormField,
    MatLabel,
    MatHint,
    MatError,
    MatInput,
    MatSuffix,
    MatIcon,
  ],
  providers: [provideFormFieldDefaults()],
  template: `
    <h2 mat-dialog-title i18n="@@changePassword.title">Cambiar la contraseña</h2>
    <form [formRoot]="passwordForm">
      <mat-dialog-content>
        <div class="flex flex-col gap-3 app-form-dialog">
          <mat-form-field>
            <mat-label i18n="@@changePassword.current">Contraseña actual</mat-label>
            <input
              matInput
              autocomplete="current-password"
              spellcheck="false"
              [type]="visible() ? 'text' : 'password'"
              [formField]="passwordForm.current"
            />
            <button
              matIconButton
              matSuffix
              type="button"
              [attr.aria-label]="visible() ? hideLabel : showLabel"
              [attr.aria-pressed]="visible()"
              (click)="visible.set(!visible())"
            >
              <mat-icon aria-hidden="true">{{
                visible() ? 'visibility_off' : 'visibility'
              }}</mat-icon>
            </button>
            @if (passwordForm.current().errors()[0]; as error) {
              <mat-error>{{ error.message }}</mat-error>
            }
          </mat-form-field>
          <mat-form-field subscriptSizing="dynamic">
            <mat-label i18n="@@changePassword.next">Contraseña nueva</mat-label>
            <input
              matInput
              autocomplete="new-password"
              spellcheck="false"
              [type]="visible() ? 'text' : 'password'"
              [formField]="passwordForm.next"
            />
            <mat-hint i18n="@@changePassword.hint">Entre {{ min }} y {{ max }} caracteres</mat-hint>
            @if (passwordForm.next().errors()[0]; as error) {
              <mat-error>{{ error.message }}</mat-error>
            }
          </mat-form-field>
          <mat-form-field>
            <mat-label i18n="@@changePassword.repeated">Repite la contraseña nueva</mat-label>
            <input
              matInput
              autocomplete="new-password"
              spellcheck="false"
              [type]="visible() ? 'text' : 'password'"
              [formField]="passwordForm.repeated"
            />
            @if (passwordForm.repeated().errors()[0]; as error) {
              <mat-error>{{ error.message }}</mat-error>
            }
          </mat-form-field>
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

  protected readonly min = MIN_PASSWORD_LENGTH;
  protected readonly max = MAX_PASSWORD_LENGTH;
  // An interpolated i18n attribute is not set on a Material button: the labels go in code
  protected readonly showLabel = $localize`:@@changePassword.show:Mostrar las contraseñas`;
  protected readonly hideLabel = $localize`:@@changePassword.hide:Ocultar las contraseñas`;

  /** The three fields are shown or hidden together, to compare them. */
  protected readonly visible = signal(false);
  protected readonly failure = signal<string | null>(null);

  protected readonly passwordForm = form(signal(EMPTY), changePasswordSchema, {
    submission: {
      onInvalid: focusFirstError,
      action: async (field) => {
        this.failure.set(null);
        const { current, next } = field().value();
        try {
          await this.auth.changePassword(current, next);
          this.ref.close(true);
        } catch (error) {
          this.failure.set(failureMessage(error));
        }
        return undefined;
      },
    },
  });
}
