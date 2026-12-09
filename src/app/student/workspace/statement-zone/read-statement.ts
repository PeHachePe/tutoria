import { Component, computed, inject, output, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';

import { GUIDE_ANCHORS, GuideAnchor } from '../../../core/guide/guide-anchor';
import { StudentVoice } from '../../settings/student-voice';
import { voiceStart, type VoiceStartFailure } from '../../settings/voice-start';
import { TutorSpeaker } from '../tutor-speaker';
import { TutorStore } from '../tutor-store';
import { VoiceTurnedOnNote } from '../tutor/voice-turned-on-note';

/**
 * What the button asks the tutor, in the language of the interface (7.4n1, D-157): the real tutor
 * reads the statement with its own words and explains it, without the solution; the scripted one
 * recognises the words.
 */
export const READ_STATEMENT_QUESTION = $localize`:@@statement.readQuestion:Léeme el enunciado y explícamelo`;

/**
 * «Léeme el enunciado» (ficha 03, 7.4n1): in the statement zone, one click asks the tutor to read the
 * statement and explain it in other words, and its answer is said aloud even if «Leer las respuestas
 * en voz alta» is off, as the student asked to be read to. It is in sight with the voice off, as
 * «Dictar» is (D-154): pressing it turns the voice on, says so, and reads when the browser is ready.
 * If the voice cannot be prepared, it says so and the answer comes in writing. The question goes up
 * as any shortcut does («Pregúntale al tutor»), so the page knows what to do with the tabs.
 */
@Component({
  selector: 'app-read-statement',
  imports: [GuideAnchor, MatButton, MatIcon, VoiceTurnedOnNote],
  template: `
    @if (shown()) {
      <button
        matButton="outlined"
        type="button"
        disabledInteractive
        [appGuideAnchor]="anchors.statementRead"
        [disabled]="!tutor?.canAsk() || start.starting()"
        [attr.aria-busy]="start.starting()"
        (click)="press()"
      >
        <mat-icon>record_voice_over</mat-icon>
        @if (start.starting()) {
          <span i18n="@@statement.read.preparing">Preparando la voz…</span>
        } @else {
          <span i18n="@@statement.read">Léeme el enunciado</span>
        }
      </button>
      @if (start.turnedOn()) {
        <app-voice-turned-on-note class="order-last basis-full" />
      }
      @if (unavailable(); as reason) {
        <p
          role="status"
          class="order-last basis-full rounded-lg bg-surface-container-high p-3 text-body-medium"
        >
          @if (reason === 'no-voice') {
            <span i18n="@@statement.read.noVoice"
              >Tu navegador no tiene una voz en este idioma, así que no puedo leértelo. Te lo
              explico por escrito.</span
            >
          } @else {
            <span i18n="@@statement.read.unavailable"
              >No he podido preparar la voz. Te lo explico por escrito.</span
            >
          }
        </p>
      }
    }
  `,
  // Its parts are items of the row of the heading: the button beside it, the notes under both
  host: { class: 'contents' },
})
export class ReadStatement {
  /** The question goes where the shortcut «Pregúntale al tutor» goes. */
  readonly askTutor = output<string>();

  // Optional: the zone also draws without a tutor around it, where there is nothing to read to
  protected readonly anchors = GUIDE_ANCHORS;
  protected readonly tutor = inject(TutorStore, { optional: true });
  private readonly speaker = inject(TutorSpeaker, { optional: true });
  private readonly voice = inject(StudentVoice);

  /** The voice could not be prepared: said, and the answer comes written. */
  protected readonly unavailable = signal<VoiceStartFailure | null>(null);

  /**
   * Where the tutor can be asked about an exercise, and not in a teacher's try (which has no voice),
   * a submitted attempt or an exam (D-150).
   */
  protected readonly shown = computed(
    () =>
      this.speaker !== null &&
      this.tutor !== null &&
      !this.tutor.general &&
      !this.tutor.off() &&
      !this.tutor.readonly(),
  );

  protected readonly start = voiceStart(
    this.voice.speakReadiness,
    () => this.ask(true),
    (reason) => {
      this.unavailable.set(reason);
      this.ask(false);
    },
  );

  protected press(): void {
    // disabledInteractive keeps the click, so the tutor answering is checked here
    if (!this.tutor?.canAsk()) return;
    this.unavailable.set(null);
    this.start.press();
  }

  private ask(aloud: boolean): void {
    if (aloud) this.speaker?.readNext();
    this.askTutor.emit(READ_STATEMENT_QUESTION);
  }
}
