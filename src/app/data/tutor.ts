import type { AppLocale } from '../core/i18n/locale';
import type { CheckTest } from './code-runner/run-result';
import type { TranslatableExercise } from './localized-text';
import type { ProactiveReason } from '../shared/proactive-reason';
import type { TutorChannel } from '../shared/tutor-channel';
import type {
  Emotion,
  HintLevel,
  Intensity,
  SessionTurn,
  ToolRequest,
  ToolResult,
  TutorTrigger,
} from './tutor/tutor-contract';
import type { TeacherPage } from './tutor/teacher-tools';
import type { StudentPage } from './tutor/tutor-tools';

// The contract the Edge Function `tutor` shares with the app lives in a file without imports
export {
  type AnsweredBy,
  answerHintLevel,
  elusionReaction,
  type Emotion,
  EMOTION_REACTIONS,
  EMOTIONS,
  type HintLevel,
  type Intensity,
  isStuckMessage,
  asksToReadStatement,
  type LeveledTurn,
  MAX_HINT_LEVEL,
  REACTION_KINDS,
  REACTION_USES,
  MAX_SESSION_TRANSCRIPT_LENGTH,
  raisesHintLevel,
  SESSION_TURNS,
  type SessionTurn,
  type ReactionKind,
  reachedHintLevel,
  skeletonBlock,
  skeletonCode,
  skeletonParameters,
  type ToolRequest,
  type ToolResult,
  TUTOR_TRIGGERS,
  type TutorEvent,
  type TutorTrigger,
} from './tutor/tutor-contract';
// Shared with the server too, and with the teacher's panel
export { PROACTIVE_REASONS, type ProactiveReason } from '../shared/proactive-reason';
export { TUTOR_CHANNELS, type TutorChannel } from '../shared/tutor-channel';

/** What the client sends to the tutor (2.6). */
export interface TutorRequest {
  /**
   * Chosen by the client for each turn and sent again when it retries it: the server answers a
   * request it already recorded with that answer, so a retry never raises the level twice (2.6).
   */
  readonly requestId: string;
  readonly attemptId: string;
  readonly kind: TutorTrigger;
  /** Only for `question`. */
  readonly message?: string;
  /** How the question arrived (7.4i1): only for `question`. */
  readonly channel?: TutorChannel;
  /** Why the tutor steps in (2.7): only for `proactive`, and required. */
  readonly reason?: ProactiveReason;
  /** Current editor content, so the tutor always sees the latest code. */
  readonly code: string;
  /** Language of the interface, which the tutor answers in (D-033). */
  readonly language: AppLocale;
  /**
   * What the queries the tutor asked for gave, run by the app: the same request goes again with
   * them, and the tutor answers with the data (2.5e).
   */
  readonly results?: readonly ToolResult[];
}

/**
 * A turn of a teacher trying an exercise as a student (4.3e, D-061): the exercise as it is in the
 * form, saved or not, and the try so far, which lives only in the browser. Nothing of it is kept.
 */
export interface TutorPreviewRequest extends Omit<TutorRequest, 'attemptId'> {
  readonly preview: TutorPreview;
}

/** What the tutor knows of an attempt, sent by the app because no attempt exists. */
export interface TutorPreview {
  readonly exercise: TranslatableExercise & {
    readonly functionName: string;
    readonly parameters: readonly string[];
    readonly tests: readonly CheckTest[];
  };
  readonly status: 'in_progress' | 'tests_failed' | 'passed';
  /** What the last run gave, with the ids of a check (`test-1`…); null before running. */
  readonly lastRun: {
    readonly passed: number;
    readonly failed: number;
    readonly failedTestIds: readonly string[];
  } | null;
  /** The earlier turns of the try, oldest first, so the hint level goes up as with a student. */
  readonly previous: readonly PreviewTurn[];
}

/** An earlier turn of a try, as the server needs it. */
export interface PreviewTurn {
  readonly trigger: TutorTrigger;
  readonly hintLevel: HintLevel;
  readonly studentMessage: string | null;
  readonly transcript: string;
  readonly emotion: Emotion;
  readonly intensity: Intensity;
  readonly elusion: boolean;
  readonly actions: readonly ToolRequest[];
}

/**
 * A question of the general conversation (7.4k, D-139): the tutor of the whole area of the student,
 * outside any exercise. No attempt, no code and no hints: only what the student asks, how it arrived
 * and the language, and what the queries the tutor asked for gave (2.5e).
 */
export interface GeneralTutorRequest {
  /** As in `TutorRequest`: chosen by the client and sent again with a retry. */
  readonly requestId: string;
  readonly message: string;
  readonly channel?: TutorChannel;
  readonly language: AppLocale;
  readonly results?: readonly ToolResult[];
  /**
   * Only when the student chose not to keep the conversation in their account (D-140): its latest
   * turns in this session, up to `SESSION_TURNS`, so the tutor follows the thread. The server keeps
   * nothing of the turn.
   */
  readonly session?: readonly SessionTurn[];
  /**
   * The page of the area the student is on (7.4k2, D-143), so the tutor does not send them where they
   * already are. None in a page it cannot go to.
   */
  readonly page?: StudentPage;
}

/**
 * A question of the teacher's mascot (7.4o, D-174): as a general conversation kept only in the tab,
 * so its latest turns always come with it, and with the pages of the teacher. It says nothing of who
 * asks: the server knows it from the account (7.4o2). The names of the students go as «Alumno 3».
 */
export interface TeacherTutorRequest extends Omit<GeneralTutorRequest, 'session' | 'page'> {
  readonly session: readonly SessionTurn[];
  /** The page of the teacher's area they are on, if it is one the tutor can open. */
  readonly page?: TeacherPage;
}

/**
 * The turns of the general conversation the mascot shows (7.4k2, D-140): enough to scroll back a long
 * while, and the page never loads a conversation that does not end. The rest stays kept until the
 * student deletes it.
 */
export const GENERAL_CONVERSATION_SHOWN = 50;

/**
 * A turn of the general conversation, which only its student sees (D-138): a question and its answer,
 * without attempt or hint level. Without «¿Te ha ayudado?» either (7.4i4, D-152): the rating is data
 * for the teacher of the exercise, and nobody but the student reads this conversation.
 */
export type GeneralInteraction = Omit<
  TutorInteraction,
  'attemptId' | 'trigger' | 'hintLevel' | 'studentMessage' | 'helpful'
> & {
  readonly studentMessage: string;
};

/** Table `tutor_interaction`, written only by the server. */
export interface TutorInteraction {
  readonly id: string;
  readonly attemptId: string;
  readonly trigger: TutorTrigger;
  readonly hintLevel: HintLevel;
  /** What the student wrote or said; null for proactive interventions. */
  readonly studentMessage: string | null;
  /** How the question arrived (7.4i1); none for hints, interventions and older questions. */
  readonly channel?: TutorChannel;
  /** The tutor's answer. */
  readonly transcript: string;
  readonly emotion: Emotion;
  readonly intensity: Intensity;
  /** The student tried to get the solution. */
  readonly elusion: boolean;
  /** What the tutor did with its tools (2.5e); none if not said. */
  readonly actions?: readonly ToolRequest[];
  readonly promptVersion: string;
  /** The model that answered (7.4k5); none for answers kept before it was (2.5). */
  readonly model?: string;
  /**
   * «¿Te ha ayudado?» (7.4i4, D-152): what the student said of the answer, which their teacher reads
   * as formative data. None while they say nothing, which is most of the time.
   */
  readonly helpful?: boolean;
  readonly createdAt: string;
}
