import {
  computed,
  DestroyRef,
  effect,
  inject,
  linkedSignal,
  Service,
  signal,
  untracked,
} from '@angular/core';

import { PROACTIVE_TIMING } from '../../core/proactive-timing';
import { runEventDetail } from '../../data/code-runner/run-result';
import type { Exercise } from '../../data/exercise';
import type { ProcessEvent } from '../../data/process-event';
import type { ProactiveReason } from '../../data/tutor';
import { awaySince } from '../../shared/away-since';
import { type AttemptEvent, proactiveReasons } from '../../shared/proactive-reason';
import { SettingsStore } from '../settings/settings-store';
import { AttemptStore } from './attempt-store';
import { BrowserSignals } from './browser-signals';
import { TutorSpeaker } from './tutor-speaker';
import { TutorStore } from './tutor-store';
import { VoiceCall } from './voice-call';

/** What the monitor needs of the exercise open: its thresholds (2.7). */
export type WatchedExercise = Pick<Exercise, 'id' | 'maxRepeatedFailures' | 'maxIdleMinutes'>;

/**
 * The proactive tutor (2.7, 6.2): right after each run and every 15 seconds (`PROACTIVE_TIMING`,
 * shorter with the dev toolbar) it works out with
 * `proactiveReasons()` whether the tutor steps in and why, and asks `TutorStore` for it. Before
 * that, it keeps quiet without asking the server when the student turned it off, is out of the tab
 * or offline, or is busy: the tutor answering or speaking, the tests running, a submission, a
 * question half written, the student speaking in a call or writing code. What waits is looked at
 * again in the next check; an achievement does not wait, as late congratulations make no sense.
 * Only an answer on its way when the run ends is waited for, a few seconds, and then the voice that
 * says it aloud, until the next check at most: the check of that run comes once they end, if the
 * code has not changed nor another run come meanwhile (7.1a3, 7.2e).
 * When the first words arrive, the same silences are looked at again (D-088).
 *
 * Opening the exercise and typing count as activity, and only the absences of this visit count:
 * a tab closed another day leaves its `focus_lost` with no return.
 *
 * It reads the events loaded with the conversation and those of this visit: the runs, the absences
 * and pastes of `BrowserSignals` and its own requests, which count even if the tutor kept quiet or
 * the request failed, so the cooldown and the episode hold and it does not ask every 15 seconds.
 * Screen scoped (the workspace route); not in the teacher's preview (D-061).
 */
@Service({ autoProvided: false })
export class ProactivityMonitor {
  private readonly settings = inject(SettingsStore);
  private readonly attempts = inject(AttemptStore);
  private readonly tutor = inject(TutorStore);
  private readonly signals = inject(BrowserSignals);
  private readonly speaker = inject(TutorSpeaker);
  /** Only where the browser can hold a call (6.1c). */
  private readonly call = inject(VoiceCall, { optional: true });
  private readonly timing = inject(PROACTIVE_TIMING);

  private readonly exercise = signal<WatchedExercise | undefined>(undefined);

  /**
   * The runs and the interventions of this visit. They start again with each load of the
   * conversation, which brings them: another attempt, or the same loaded again.
   */
  private readonly visitEvents = linkedSignal<readonly ProcessEvent[], readonly AttemptEvent[]>({
    source: this.tutor.loadedEvents,
    computation: () => [],
  });

  /** The last turn the student asked for, a question or a hint: it counts as activity (D-068). */
  private readonly lastTurnAt = computed(() => {
    const asked = this.tutor
      .turns()
      .filter((turn) => turn.trigger !== 'proactive')
      .map((turn) => Date.parse(turn.createdAt));
    return asked.length > 0 ? Math.max(...asked) : null;
  });

  constructor() {
    // Each check schedules the next one with the times of that moment, so making them shorter (dev
    // toolbar) takes effect at the next one
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      void this.check('timer');
      timer = setTimeout(tick, this.timing().checkMs);
    };
    timer = setTimeout(tick, this.timing().checkMs);
    inject(DestroyRef).onDestroy(() => clearTimeout(timer));
    // Boundary with the timer and the request (4.8): a run is the answer of an imperative call, and
    // the check right after it may send another. Only the run is followed: the rest is read as it is
    effect(() => {
      const run = this.attempts.lastRun();
      if (!run) return;
      untracked(() => {
        this.record({
          type: 'run',
          timestamp: new Date().toISOString(),
          detail: runEventDetail(run),
        });
        void this.check('run');
      });
    });
  }

  /** The exercise open, whose thresholds it uses: the page passes it on once it has loaded. */
  watch(exercise: WatchedExercise): void {
    this.exercise.set(exercise);
  }

  /**
   * Right after a run it takes the first reason; on the timer, the first that is not an
   * achievement, which would come late there and must not hide the others.
   */
  private async check(after: 'run' | 'timer'): Promise<void> {
    if (
      after === 'run' &&
      (this.tutor.answering() || this.tutor.intervening() || this.speaker.saying() !== null)
    ) {
      const run = this.attempts.lastRun();
      await this.tutor.settled();
      // Then the voice, if it says an answer aloud: it is not cut, nor the achievement lost (7.2e)
      await this.speakerQuiet();
      if (this.attempts.lastRun() !== run) return;
    }
    const attempt = this.attempts.attempt();
    const exercise = this.exercise();
    if (!attempt || exercise?.id !== attempt.exerciseId) return;
    if (!this.tutor.canAsk() || this.tutor.intervening() || this.silenced(attempt.id)) return;
    // Never while writing code: after a run, if it changed while the tests ran; on the timer, until
    // the code has been still for a while
    if (after === 'run' ? this.attempts.runOutdated() : this.writing()) return;
    const now = Date.now();
    const { idleMinutes, limits } = this.timing();
    const reasons = proactiveReasons(
      {
        status: attempt.status,
        // Opening the exercise and typing, even unsaved, are activity too
        updatedAt: new Date(
          Math.max(
            Date.parse(attempt.updatedAt),
            this.attempts.openedAt(),
            this.attempts.lastEditAt(),
          ),
        ).toISOString(),
        events: [
          ...this.tutor.loadedEvents(),
          ...this.signals.events(attempt.id),
          ...this.visitEvents(),
        ],
        lastTurnAt: this.lastTurnAt(),
        thresholds: {
          maxRepeatedFailures: exercise.maxRepeatedFailures,
          maxIdleMinutes: idleMinutes ?? exercise.maxIdleMinutes,
        },
        now,
      },
      limits,
    );
    const reason = after === 'run' ? reasons[0] : reasons.find((r) => this.waits(r));
    if (!reason) return;
    const stillWanted = () => !this.silenced(attempt.id) && this.attempts.lastEditAt() <= now;
    const spoke = await this.tutor.intervene(reason, stillWanted);
    // Another exercise opened meanwhile has events of its own
    if (this.attempts.attempt()?.id !== attempt.id) return;
    this.record({
      type: 'proactive_intervention',
      timestamp: new Date(now).toISOString(),
      detail: { silent: !spoke, reason },
    });
  }

  /**
   * Resolves once the voice is quiet, at most until the next check of the timer: a congratulation
   * later than that comes late, and then the check finds the voice still speaking and keeps quiet.
   */
  private speakerQuiet(): Promise<void> {
    return new Promise((resolve) => {
      const timeout = setTimeout(resolve, this.timing().checkMs);
      void this.speaker.quiet().then(() => {
        clearTimeout(timeout);
        resolve();
      });
    });
  }

  /**
   * What the timer takes up: an idle pause, or failures that waited for their moment in this
   * visit. Not an achievement, which would come late, nor the failures of another day: opening the
   * exercise is not the moment to say «you have been on the same test for a while».
   */
  private waits(reason: ProactiveReason): boolean {
    return (
      reason === 'idle' ||
      (reason === 'failures' && this.visitEvents().some((event) => event.type === 'run'))
    );
  }

  /** The student changed the code a moment ago. */
  private writing(): boolean {
    return Date.now() - this.attempts.lastEditAt() < this.timing().writingPauseMs;
  }

  /**
   * The silences of the client (2.7): it does not even ask the server, and drops what arrives. Away
   * only by the absences of this visit.
   */
  private silenced(attemptId: string): boolean {
    return (
      !this.settings.proactive() ||
      this.tutor.drafting() ||
      this.speaker.saying() !== null ||
      this.call?.state() === 'hearing' ||
      this.attempts.running() ||
      this.attempts.submitting() ||
      !this.attempts.editable() ||
      navigator.onLine === false ||
      awaySince(this.signals.events(attemptId)) !== null
    );
  }

  private record(event: AttemptEvent): void {
    this.visitEvents.update((events) => [...events, event]);
  }
}
