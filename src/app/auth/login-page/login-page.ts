import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { email, form, FormField, FormRoot, required, submit } from '@angular/forms/signals';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatCard } from '@angular/material/card';
import { MatError, MatFormField, MatLabel, MatSuffix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { Router } from '@angular/router';

import { APP_NAME } from '../../core/app-title-strategy';
import { provideFormFieldDefaults } from '../../core/form-field-defaults';
import { PreferencesSync } from '../../core/preferences/preferences-sync';
import { LanguageMenu } from '../../shared/language-menu/language-menu';
import { Mascot } from '../../shared/mascot/mascot';
import { ThemeMenu } from '../../shared/theme-menu/theme-menu';
import { afterSignInPath } from '../after-sign-in-path';
import { AuthStore } from '../auth-store';
import { DEMO_SITE_LINK, PUBLIC_DEMO } from '../../core/public-demo';
import { DEMO_ACCOUNTS, DemoAccount } from '../demo-accounts';
import { DemoTag } from './demo-tag';
import { signInErrorMessage } from '../sign-in-error-message';
import { focusFirstError } from '../../shared/focus-first-error';

/**
 * Login (ficha 01-acceso, RF-01): email and password with Signal Forms (4.6). After signing in it
 * goes back to the page asked for without a session, or to the home of the role (D-019, D-021).
 * During development it also offers the demo accounts in a menu; only the dev environments provide them.
 */
@Component({
  selector: 'app-login-page',
  imports: [
    DemoTag,
    FormRoot,
    FormField,
    MatCard,
    MatFormField,
    MatLabel,
    MatError,
    MatSuffix,
    MatInput,
    MatButton,
    MatIconButton,
    MatIcon,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    Mascot,
    LanguageMenu,
    ThemeMenu,
  ],
  templateUrl: './login-page.html',
  // Loaded on its own, outside the areas: it brings the defaults of its fields (D-021)
  providers: [provideFormFieldDefaults()],
})
export class LoginPage {
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly preferences = inject(PreferencesSync);

  /**
   * `?redirect=` (REDIRECT_PARAM), set by the role guard: the page to come back to. The router binds
   * query params to inputs by name, and Angular only accepts a literal as an input alias, so the
   * name must match the constant; the e2e test of the redirect checks that it does.
   */
  readonly redirect = input<string>();

  protected readonly appName = APP_NAME;
  protected readonly demoAccounts = inject(DEMO_ACCOUNTS);
  /** The public demo, for whoever wants to try the app without an account (7.4h3). */
  protected readonly demoSite = inject(DEMO_SITE_LINK);
  /** Inside the public demo, the login says what is simulated. */
  protected readonly publicDemo = inject(PUBLIC_DEMO);
  protected readonly passwordVisible = signal(false);
  protected readonly sessionEndMessage = computed(() => {
    switch (this.auth.sessionEnd()) {
      case 'ended':
        return $localize`:@@login.sessionEnded:Se ha cerrado tu sesión, quizá en otra pestaña. Vuelve a entrar para seguir donde lo dejaste.`;
      case 'expired':
        return $localize`:@@login.sessionExpired:Tu sesión ha caducado. Vuelve a entrar para seguir donde lo dejaste.`;
      default:
        return null;
    }
  });

  protected readonly model = signal({ email: '', password: '' });
  /** Why the last sign-in failed, as an alert of the form; gone as soon as a field changes. */
  protected readonly failure = linkedSignal<unknown, string | null>({
    source: this.model,
    computation: () => null,
  });
  protected readonly loginForm = form(
    this.model,
    (path) => {
      required(path.email, {
        message: $localize`:@@login.errors.emailRequired:Introduce tu correo`,
      });
      email(path.email, {
        message: $localize`:@@login.errors.emailInvalid:El correo no es válido`,
      });
      required(path.password, {
        message: $localize`:@@login.errors.passwordRequired:Introduce tu contraseña`,
      });
    },
    {
      submission: {
        // The failure goes to its own signal, as in the dialogs, not back to the form: an error
        // returned here would leave the form invalid until a field changes, and «Entrar» could not
        // send the same data again after losing the network (step 7.1a1)
        action: async (field) => {
          this.failure.set(null);
          const result = await this.auth.signIn(field().value());
          if (!result.ok) {
            this.failure.set(signInErrorMessage(result.error));
            return undefined;
          }
          // Still submitting until the next page shows, so the button keeps saying "Entrando…". With
          // the account in another language, the page loads there in it (7.4h2); with a password
          // given by the administration, only once it is changed: the server keeps the account's
          // preferences until then, and the role guard sends the user to change it (D-151)
          const target = afterSignInPath(this.redirect());
          if (!result.user.mustChangePassword && (await this.preferences.signedIn(target))) {
            return undefined;
          }
          await this.router.navigateByUrl(target);
          return undefined;
        },
        // Focus management: move the focus to the first invalid field
        onInvalid: focusFirstError,
      },
    },
  );

  protected togglePassword(): void {
    this.passwordVisible.update((visible) => !visible);
  }

  /** Fills the form with a demo account and sends it, as if typed: same "Entrando…" and errors. */
  protected async signInAs(account: DemoAccount): Promise<void> {
    this.model.set({ email: account.email, password: account.password });
    await submit(this.loginForm);
  }
}
