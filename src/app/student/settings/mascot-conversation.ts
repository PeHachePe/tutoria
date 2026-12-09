import { Component, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatSlideToggle } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';

import { confirmAction } from '../../shared/confirm-dialog/confirm-dialog';
import { TutorStore } from '../workspace/tutor-store';
import { SettingsStore } from './settings-store';

/**
 * The privacy of the general conversation of the mascot (7.4k2, D-140), in Ajustes › Mascota:
 * whether it is kept in the account or only while this tab is open, and «Borrar la conversación general»,
 * which deletes all of it after saying so. The conversations of the exercises are not touched: they
 * belong to their attempts, which the teacher follows.
 */
@Component({
  selector: 'app-mascot-conversation',
  imports: [MatButton, MatIcon, MatSlideToggle],
  template: `
    <div class="flex flex-col gap-1">
      <mat-slide-toggle
        [checked]="settings.mascotHistory()"
        (change)="settings.setMascotHistory($event.checked)"
        aria-describedby="settings-mascot-history-hint"
        i18n="@@settings.mascot.history"
      >
        Guardar la conversación en tu cuenta
      </mat-slide-toggle>
      <p
        id="settings-mascot-history-hint"
        class="ps-14 text-body-small text-on-surface-variant"
        i18n="@@settings.mascot.history.hint"
      >
        Activado, la conversación con la mascota sigue ahí al volver o en otro dispositivo, y solo
        la ves tú. Desactivado, solo dura mientras tengas abierta esta pestaña: al cerrarla, al
        cerrar el navegador o al cerrar la sesión, se pierde, y TutorIA no guarda nada. Lo que ya
        estaba guardado sigue ahí hasta que lo borres.
      </p>
    </div>
    <div class="flex flex-col items-start gap-1">
      <button matButton="outlined" type="button" [disabled]="clearing()" (click)="clear()">
        <mat-icon aria-hidden="true">delete_forever</mat-icon>
        <span i18n="@@settings.mascot.clear">Borrar la conversación general</span>
      </button>
      <p class="text-body-small text-on-surface-variant" i18n="@@settings.mascot.clear.hint">
        Borra toda tu conversación con la mascota, la guardada y la de esta sesión. Las
        conversaciones con el tutor de cada ejercicio no se borran.
      </p>
    </div>
  `,
  host: { class: 'flex flex-col gap-4' },
})
export class MascotConversation {
  protected readonly settings = inject(SettingsStore);
  private readonly tutor = inject(TutorStore);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly clearing = signal(false);

  protected async clear(): Promise<void> {
    const confirmed = await confirmAction(this.dialog, {
      title: $localize`:@@settings.mascot.clear.confirm.title:¿Borrar toda la conversación general con la mascota?`,
      text: $localize`:@@settings.mascot.clear.confirm.text:Se borrará todo lo que habéis hablado fuera de los ejercicios: lo guardado en tu cuenta y lo de esta sesión. No se puede deshacer. Las conversaciones con el tutor de cada ejercicio no se borran.`,
      confirm: $localize`:@@settings.mascot.clear.confirm.button:Borrar todo`,
    });
    if (!confirmed) return;
    this.clearing.set(true);
    try {
      await this.tutor.clearConversation();
      this.snackBar.open($localize`:@@settings.mascot.clear.done:Conversación borrada.`);
    } catch {
      this.snackBar.open(
        $localize`:@@settings.mascot.clear.failed:No se ha podido borrar la conversación. Inténtalo de nuevo.`,
      );
    } finally {
      this.clearing.set(false);
    }
  }
}
