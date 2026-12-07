import type {
  GeneralInteraction,
  GeneralTutorRequest,
  TutorEvent,
  TutorPreviewRequest,
  TutorRequest,
} from './tutor';
import type { TutorReportDraft } from './tutor-report';

/**
 * The AI tutor (2.6). Abstract class without a decorator: it is the injection token (4.2, D-005).
 */
export abstract class TutorService {
  /** The answer as `meta` → `delta`(s) → `done`; the server decides the hint level. */
  abstract ask(request: TutorRequest): AsyncIterable<TutorEvent>;

  /**
   * «Probar como alumno» (4.3e, D-061): the same answer for a teacher trying an exercise, with the
   * exercise and the try instead of an attempt, and nothing kept. `forbidden` for a student.
   */
  abstract tryOut(request: TutorPreviewRequest): AsyncIterable<TutorEvent>;

  /**
   * The general conversation of the student (7.4k, D-138), outside any exercise, oldest first: one
   * for each student, which only they see; its latest `GENERAL_CONVERSATION_SHOWN` turns, as the
   * rest stays kept until it is deleted. `forbidden` for the staff.
   */
  abstract conversation(): Promise<readonly GeneralInteraction[]>;

  /** «Borrar la conversación» (7.4k2, D-140): all of the general conversation kept, at once. */
  abstract clearConversation(): Promise<void>;

  /** A question of the general conversation, answered as `ask()` does, without hints (D-139). */
  abstract converse(request: GeneralTutorRequest): AsyncIterable<TutorEvent>;

  /**
   * When the student's turns of the tutor were counted in the last 24 hours, in both conversations,
   * for `getTutorQuota` (7.4k4): only their own. `forbidden` for the staff.
   */
  abstract requestTimes(): Promise<readonly string[]>;

  /**
   * «Informar de un problema» (7.4k5, D-148): sends what the student saw of the conversation to the
   * administration. `rate_limited` past a few a day; `forbidden` for the staff.
   */
  abstract report(report: TutorReportDraft): Promise<void>;
}
