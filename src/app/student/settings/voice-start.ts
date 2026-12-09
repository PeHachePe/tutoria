import { effect, inject, type Signal, signal, untracked } from '@angular/core';

import { SettingsStore } from './settings-store';
import type { VoiceReadiness } from './student-voice';

/** Why the voice could not be prepared. */
export type VoiceStartFailure = 'service-unavailable' | 'no-voice';

/** What the student asked for with the voice off or still loading (7.4i6). */
export interface VoiceStart {
  /** The browser is preparing: the button waits, busy. */
  readonly starting: Signal<boolean>;
  /** The press turned the voice on: said to the student, with where to turn it off. */
  readonly turnedOn: Signal<boolean>;
  /**
   * The student pressed: starts now if the voice is ready, or turns it on and starts when it is. The
   * button is disabled while `starting()`, so whoever calls it ignores the press then.
   */
  press(): void;
  /** The student went on (typed, sent): the note that the voice was turned on goes. */
  dismiss(): void;
}

/**
 * «Dictar» and «Llamar al tutor» work only with the voice loaded, but they are in sight with it off
 * (7.4i6, D-154): pressing turns it on and runs `ready` once it is. If it cannot be prepared, what the
 * press turned on goes back to off, so the settings say what is true, and `failed` tells why. For use in
 * an injection context, as a field of the component.
 *
 * The `effect()` is the boundary with Web Speech (4.8): the code downloading and the browser saying
 * where it listens come as a resource, with no event to wait for.
 */
export function voiceStart(
  readiness: Signal<VoiceReadiness>,
  ready: () => void,
  failed: (reason: VoiceStartFailure) => void,
): VoiceStart {
  const settings = inject(SettingsStore);
  const starting = signal(false);
  const turnedOn = signal(false);

  effect(() => {
    if (!starting()) return;
    const state = readiness();
    if (state === 'preparing') return;
    untracked(() => {
      starting.set(false);
      if (state === 'ready') {
        ready();
        return;
      }
      if (turnedOn()) settings.setVoice(false);
      turnedOn.set(false);
      failed(state === 'no-voice' ? 'no-voice' : 'service-unavailable');
    });
  });

  return {
    starting: starting.asReadonly(),
    turnedOn: turnedOn.asReadonly(),
    press: () => {
      turnedOn.set(false);
      if (readiness() === 'ready') {
        ready();
        return;
      }
      if (!settings.voice()) {
        settings.setVoice(true);
        turnedOn.set(true);
      }
      starting.set(true);
    },
    dismiss: () => turnedOn.set(false),
  };
}
