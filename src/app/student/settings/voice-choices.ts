import type { RingStyle } from '../../core/speech/call-sounds';
import type { SpeechRate } from '../../core/speech/speech-service';

/** The speeds of the tutor's voice, in Ajustes › Voz and in the settings of a call (7.4n7b). */
export const RATE_CHOICES: readonly { readonly rate: SpeechRate; readonly label: string }[] = [
  { rate: 'slow', label: $localize`:@@settings.voice.rate.slow:Lenta` },
  { rate: 'normal', label: $localize`:@@settings.voice.rate.normal:Normal` },
  { rate: 'fast', label: $localize`:@@settings.voice.rate.fast:Rápida` },
];

/** The rings of a call the student chooses (7.4n7a), in the same two places. */
export const RING_CHOICES: readonly { readonly style: RingStyle; readonly label: string }[] = [
  { style: 'trill', label: $localize`:@@settings.voice.ring.trill:Trino` },
  { style: 'bells', label: $localize`:@@settings.voice.ring.bells:Campanitas` },
  { style: 'drops', label: $localize`:@@settings.voice.ring.drops:Gotas` },
  { style: 'melody', label: $localize`:@@settings.voice.ring.melody:Melodía` },
];
