import { Component, input, signal } from '@angular/core';
import { type FieldTree, FormField } from '@angular/forms/signals';
import { MatIconButton } from '@angular/material/button';
import { MatError, MatFormField, MatHint, MatLabel, MatSuffix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';

import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '../../data/admin/user-rules';
import type { ChangePasswordModel } from './change-password-form';

/**
 * The three fields of changing one's own password, with one button that shows or hides the three
 * together, to compare them: in the dialog of the user menu (7.4h2) and on the page of the first
 * sign-in (7.4i3), which names the current one as the one the school gave.
 */
@Component({
  selector: 'app-change-password-fields',
  imports: [
    FormField,
    MatFormField,
    MatLabel,
    MatHint,
    MatError,
    MatInput,
    MatSuffix,
    MatIcon,
    MatIconButton,
  ],
  host: { class: 'flex flex-col gap-3' },
  template: `
    <mat-form-field>
      <mat-label>{{ currentLabel() }}</mat-label>
      <input
        matInput
        autocomplete="current-password"
        spellcheck="false"
        [type]="visible() ? 'text' : 'password'"
        [formField]="field().current"
      />
      <button
        matIconButton
        matSuffix
        type="button"
        [attr.aria-label]="visible() ? hideLabel : showLabel"
        [attr.aria-pressed]="visible()"
        (click)="visible.set(!visible())"
      >
        <mat-icon aria-hidden="true">{{ visible() ? 'visibility_off' : 'visibility' }}</mat-icon>
      </button>
      @if (field().current().errors()[0]; as error) {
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
        [formField]="field().next"
      />
      <mat-hint i18n="@@changePassword.hint">Entre {{ min }} y {{ max }} caracteres</mat-hint>
      @if (field().next().errors()[0]; as error) {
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
        [formField]="field().repeated"
      />
      @if (field().repeated().errors()[0]; as error) {
        <mat-error>{{ error.message }}</mat-error>
      }
    </mat-form-field>
  `,
})
export class ChangePasswordFields {
  readonly field = input.required<FieldTree<ChangePasswordModel>>();
  readonly currentLabel = input($localize`:@@changePassword.current:Contraseña actual`);

  protected readonly min = MIN_PASSWORD_LENGTH;
  protected readonly max = MAX_PASSWORD_LENGTH;
  // An interpolated i18n attribute is not set on a Material button: the labels go in code
  protected readonly showLabel = $localize`:@@changePassword.show:Mostrar las contraseñas`;
  protected readonly hideLabel = $localize`:@@changePassword.hide:Ocultar las contraseñas`;

  /** The three fields are shown or hidden together, to compare them. */
  protected readonly visible = signal(false);
}
