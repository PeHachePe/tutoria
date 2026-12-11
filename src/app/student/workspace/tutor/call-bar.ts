import { Component, computed, input, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';

import { CALL_KEYS } from '../../../shared/keyboard-shortcuts';
import { Mascot, type MascotMood } from '../../../shared/mascot/mascot';
import type { CallState } from '../voice-call';

/** What each state shows: the icon and its name, announced once (listening and hearing share it). */
const STATES: Record<CallState, { readonly icon: string; readonly label: string }> = {
  listening: { icon: 'mic', label: $localize`:@@call.listening:Te escucho` },
  hearing: { icon: 'graphic_eq', label: $localize`:@@call.listening:Te escucho` },
  thinking: { icon: 'more_horiz', label: $localize`:@@call.thinking:Pensando…` },
  speaking: { icon: 'volume_up', label: $localize`:@@call.speaking:Hablando…` },
  standby: { icon: 'pause', label: $localize`:@@call.standby:En espera` },
};

/** The call rings and greets before it listens: what is said then is not heard. */
const CALLING = { icon: 'call', label: $localize`:@@call.calling:Llamando…` };

/** The mascot is the face of the tutor in the call: in the card, the panel and folded. */
const MOODS: Record<CallState, MascotMood> = {
  listening: 'chat',
  hearing: 'chat',
  thinking: 'thinking',
  speaking: 'speaking',
  standby: 'idle',
};

export function callMood(state: CallState): MascotMood {
  return MOODS[state];
}

/** The icon and the name of the state, also for the line of the folded tutor. */
export function callShown(
  state: CallState,
  microphoneOpen: boolean,
): { readonly icon: string; readonly label: string } {
  // Listening with the microphone still closed is the call ringing and greeting (7.4g2): «Te
  // escucho» only once the student can be heard
  return state === 'listening' && !microphoneOpen ? CALLING : STATES[state];
}

/** The name of a button with its key, for its tooltip (ficha 04). */
function withKey(action: string, key: string): string {
  return `${action} (${key})`;
}

/**
 * The card of a call with the tutor (2.11, ficha 04): the mascot as the tutor's face, with a ring
 * while the microphone is open; where the call is; what the browser is understanding or, as a
 * subtitle, the sentence the tutor says; and the buttons of the state, with «Colgar» always. No
 * services, so the showcase shows it in every state. A change of state never moves the focus.
 */
@Component({
  selector: 'app-call-bar',
  imports: [Mascot, MatButton, MatIcon, MatTooltip],
  templateUrl: './call-bar.html',
  host: { class: 'block' },
})
export class CallBar {
  readonly state = input.required<CallState>();
  /** What the browser has understood of the turn of the student. */
  readonly heard = input('');
  /** The sentence the tutor says now. */
  readonly saying = input<string | null>(null);
  readonly microphoneOpen = input(false);
  /** Control alone interrupts, unless the student switched it off (7.4m, D-155). */
  readonly controlKey = input(true);

  /** «Pausar»: on hold. */
  readonly hold = output<void>();
  readonly correct = output<void>();
  readonly interrupt = output<void>();
  /** «Seguir hablando». */
  readonly keepTalking = output<void>();
  readonly hangUp = output<void>();

  protected readonly shown = computed(() => callShown(this.state(), this.microphoneOpen()));
  protected readonly mood = computed(() => callMood(this.state()));

  /** Under the state: what is said, or what the student needs to know of the microphone. */
  protected readonly detail = computed(() => {
    switch (this.state()) {
      case 'listening':
        // Ringing: the microphone is closed, so nothing said now is heard
        return this.microphoneOpen()
          ? { text: $localize`:@@call.hint.listening:Habla cuando quieras.`, muted: true }
          : { text: $localize`:@@call.hint.closed:Micrófono cerrado.`, muted: true };
      case 'hearing':
        return { text: this.heard(), muted: false };
      case 'speaking':
        return { text: this.saying() ?? '', muted: false };
      default:
        return { text: $localize`:@@call.hint.closed:Micrófono cerrado.`, muted: true };
    }
  });

  protected readonly keys = CALL_KEYS;
  protected readonly pauseTooltip = withKey($localize`:@@call.pause:Pausar`, CALL_KEYS.hold.label);
  private readonly interruptLabel = $localize`:@@call.interrupt:Interrumpir`;
  /** With Control switched off, the key is not named: it would promise what it no longer does. */
  protected readonly interruptTooltip = computed(() =>
    this.controlKey()
      ? withKey(this.interruptLabel, CALL_KEYS.interrupt.label)
      : this.interruptLabel,
  );
  protected readonly resumeTooltip = withKey(
    $localize`:@@call.resume:Seguir hablando`,
    CALL_KEYS.hold.label,
  );
}
