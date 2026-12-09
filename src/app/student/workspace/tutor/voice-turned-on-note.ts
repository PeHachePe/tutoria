import { Component } from '@angular/core';
import { MatIcon } from '@angular/material/icon';

/**
 * Said when «Dictar» or «Llamar al tutor» turned the voice on (7.4i6, D-154): what happened and where
 * to turn it off, the only place. It goes when the student types or sends.
 */
@Component({
  selector: 'app-voice-turned-on-note',
  imports: [MatIcon],
  template: `
    <div
      role="status"
      class="flex items-center gap-2 rounded-lg bg-surface-container-high p-3 text-on-surface"
    >
      <mat-icon class="shrink-0 text-primary" aria-hidden="true">record_voice_over</mat-icon>
      <p class="min-w-0 flex-1 text-body-medium" i18n="@@voice.turnedOnNote">
        He activado la voz del tutor. Puedes desactivarla en Ajustes › Hablar con el tutor por voz.
      </p>
    </div>
  `,
})
export class VoiceTurnedOnNote {}
