import { DatePipe } from '@angular/common';
import { Component, inject, linkedSignal, resource, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';

import { AuthService } from '../../data/auth-service';
import { confirmAction } from '../../shared/confirm-dialog/confirm-dialog';

/**
 * «Solicitar la baja de mis datos» (7.4e, GDPR art. 17), in «Tus datos» and in the settings: one
 * step with a confirmation, which sends a notice to the administration. It disables or deletes the
 * account; the student does not delete it, or they would be left out of their class. Once asked,
 * it says when, instead of the button.
 */
@Component({
  selector: 'app-data-deletion-request',
  imports: [DatePipe, MatButton, MatIcon],
  template: `
    <!-- The line that replaces the button is announced when it appears -->
    <div role="status">
      @if (requestedAt(); as at) {
        <p class="flex items-start gap-2 text-body-medium">
          <mat-icon class="shrink-0 text-primary" aria-hidden="true">mark_email_read</mat-icon>
          <span i18n="@@dataDeletion.sent"
            >Pediste la baja de tus datos el {{ at | date: 'longDate' }}. La administración de
            TutorIA dará de baja tu cuenta.</span
          >
        </p>
      }
    </div>
    @if (!requestedAt() && !request.isLoading()) {
      <button matButton="outlined" type="button" [disabled]="sending()" (click)="ask()">
        <mat-icon aria-hidden="true">person_remove</mat-icon>
        <span i18n="@@dataDeletion.ask">Solicitar la baja de mis datos</span>
      </button>
    }
  `,
})
export class DataDeletionRequest {
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  /** A failure to read it leaves the button: asking again answers the first date. */
  protected readonly request = resource({
    loader: () => this.auth.dataDeletionRequest().catch(() => null),
  });
  protected readonly requestedAt = linkedSignal(() =>
    this.request.hasValue() ? this.request.value() : null,
  );
  protected readonly sending = signal(false);

  protected async ask(): Promise<void> {
    const confirmed = await confirmAction(this.dialog, {
      title: $localize`:@@dataDeletion.confirm.title:¿Solicitar la baja de tus datos?`,
      text: $localize`:@@dataDeletion.confirm.text:La administración de TutorIA recibirá tu petición y dará de baja tu cuenta: dejarás de poder entrar y se borrará tu trabajo. Hasta entonces, puedes seguir usándola.`,
      confirm: $localize`:@@dataDeletion.confirm.button:Solicitar la baja`,
    });
    if (!confirmed) return;
    this.sending.set(true);
    try {
      this.requestedAt.set(await this.auth.requestDataDeletion());
    } catch {
      this.snackBar.open(
        $localize`:@@dataDeletion.failed:No se ha podido enviar la petición. Inténtalo de nuevo.`,
      );
    } finally {
      this.sending.set(false);
    }
  }
}
