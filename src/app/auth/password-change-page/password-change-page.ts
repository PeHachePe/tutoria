import { Component, computed, inject, input, signal } from '@angular/core';
import { form, FormRoot } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import { MatCard } from '@angular/material/card';
import { MatIcon } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';

import { APP_PATHS } from '../../core/app-paths';
import { APP_NAME } from '../../core/app-title-strategy';
import { provideFormFieldDefaults } from '../../core/form-field-defaults';
import { PreferencesSync } from '../../core/preferences/preferences-sync';
import { ChangePasswordFields } from '../../shared/change-password/change-password-fields';
import {
  changePasswordFailure,
  changePasswordSchema,
  EMPTY_CHANGE_PASSWORD,
} from '../../shared/change-password/change-password-form';
import { focusFirstError } from '../../shared/focus-first-error';
import { LanguageMenu } from '../../shared/language-menu/language-menu';
import { Mascot } from '../../shared/mascot/mascot';
import { ThemeMenu } from '../../shared/theme-menu/theme-menu';
import { afterSignInPath } from '../after-sign-in-path';
import { AuthStore } from '../auth-store';

/**
 * The first password (7.4i3, D-151, ficha 01-acceso): whoever signs in with the password the
 * administration gave them (a new account, the list of students or a reset) chooses their own
 * before anything else, on a page of its own outside the areas, as the server lets them do nothing
 * else meanwhile. It asks for the given one too, as the dialog of the user menu (D-128). Once
 * changed it goes on to the page asked for (`?redirect=`, set by the role guard), in the language
 * of the account, where the notice on the data, the welcome and the tours start as on any first
 * visit.
 */
@Component({
  selector: 'app-password-change-page',
  imports: [
    FormRoot,
    ChangePasswordFields,
    MatCard,
    MatButton,
    MatIcon,
    Mascot,
    LanguageMenu,
    ThemeMenu,
  ],
  templateUrl: './password-change-page.html',
  // Loaded on its own, outside the areas: it brings the defaults of its fields (D-021)
  providers: [provideFormFieldDefaults()],
})
export class PasswordChangePage {
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly preferences = inject(PreferencesSync);
  private readonly snackBar = inject(MatSnackBar);

  /** `?redirect=` (REDIRECT_PARAM), set by the role guard: the page to go on to. */
  readonly redirect = input<string>();

  protected readonly appName = APP_NAME;
  protected readonly user = this.auth.user;
  protected readonly givenLabel = $localize`:@@passwordChange.given:Contraseña que te dio el centro`;
  protected readonly failure = signal<string | null>(null);
  protected readonly signingOut = signal(false);
  protected readonly busy = computed(() => this.passwordForm().submitting() || this.signingOut());

  protected readonly passwordForm = form(signal(EMPTY_CHANGE_PASSWORD), changePasswordSchema, {
    submission: {
      onInvalid: focusFirstError,
      // Still submitting until the next page shows, so the button keeps saying «Guardando…»
      action: async (field) => {
        this.failure.set(null);
        const { current, next } = field().value();
        try {
          await this.auth.changePassword(current, next);
        } catch (error) {
          this.failure.set(changePasswordFailure(error));
          return undefined;
        }
        this.snackBar.open($localize`:@@changePassword.done:Contraseña cambiada`);
        const target = afterSignInPath(this.redirect());
        if (await this.preferences.signedIn(target)) return undefined;
        await this.router.navigateByUrl(target);
        return undefined;
      },
    },
  });

  /** «Cerrar sesión»: somebody else's account, or the password is not at hand. */
  protected async signOut(): Promise<void> {
    this.signingOut.set(true);
    await this.auth.signOut();
    await this.router.navigateByUrl(APP_PATHS.login);
  }
}
