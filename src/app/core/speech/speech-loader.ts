import { DOCUMENT, inject, injectAsync, Service } from '@angular/core';

import { recognitionOf } from './speech-recognition-api';
import type { SpeechService } from './speech-service';

/**
 * Fetches the Web Speech code apart from the rest, and only when the voice is on or the student asks
 * to dictate (2.11, 7.4i6).
 */
@Service()
export class SpeechLoader {
  private readonly web = injectAsync(() =>
    import('./web-speech-service').then((file) => file.WebSpeechService),
  );

  /**
   * Whether this browser has speech recognition at all, known without downloading the Web Speech code:
   * «Dictar» is offered with the voice off (7.4i6).
   */
  readonly recognitionSupported = recognitionOf(inject(DOCUMENT).defaultView) !== undefined;

  /** Downloads the Web Speech code the first time: only with the voice on (2.11). */
  load(): Promise<SpeechService> {
    return this.web();
  }
}
