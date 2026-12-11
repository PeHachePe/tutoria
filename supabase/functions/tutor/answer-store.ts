import type { RunTest } from '../../../src/app/data/code-runner/run-result.ts';
import type { TranslatableExercise } from '../../../src/app/data/localized-text.ts';
import type {
  AnsweredBy,
  Emotion,
  HintLevel,
  Intensity,
  ToolRequest,
  TutorTrigger,
} from '../../../src/app/data/tutor/tutor-contract.ts';
import type {
  AttemptEvent,
  ProactiveReason,
  ReasonThresholds,
} from '../../../src/app/shared/proactive-reason.ts';
import type { TutorChannel } from '../../../src/app/shared/tutor-channel.ts';
import type { ProviderSetting } from '../_shared/provider-setting.ts';
import type { ModelAnswer } from './model-answer.ts';

/** An earlier turn of the conversation, oldest first. */
export interface PreviousTurn {
  readonly trigger: TutorTrigger;
  readonly hintLevel: HintLevel;
  readonly studentMessage: string | null;
  readonly transcript: string;
  /** How the tutor answered, sent back with its message as the JSON it wrote (2.5d). */
  readonly emotion: Emotion;
  readonly intensity: Intensity;
  readonly elusion: boolean;
  /** What the tutor did with its tools (2.5e), so it knows it already did it. */
  readonly actions: readonly ToolRequest[];
}

/** What the last run left in its `run` event (2.8). */
export interface LastRun {
  readonly passed: number;
  readonly failed: number;
  readonly failedTestIds: readonly string[];
}

/** What the tutor needs to know of an attempt to answer about it. */
export interface TutorAttempt {
  readonly userId: string;
  /**
   * Whether its owner's account may use the app: active and with the password changed if the
   * administration gave it (`isOpenAccount`, D-151).
   */
  readonly ownerActive: boolean;
  readonly status: 'in_progress' | 'tests_failed' | 'passed' | 'submitted';
  /** Whether its student still sees its assignment and is in its group (`is_open_attempt`). */
  readonly open: boolean;
  /** The code the server has: the last run's while the attempt is not back in progress. */
  readonly currentCode: string;
  /** Its texts in every language it has: the prompt takes those of the request (D-045). */
  readonly exercise: TranslatableExercise & {
    readonly functionName: string;
    /** The names of its parameters, in English; empty if the exercise does not have them (D-057). */
    readonly parameters: readonly string[];
    /** All of them, in their order: the prompt only shows the values of the visible ones. */
    readonly tests: readonly RunTest[];
  };
  readonly lastRun: LastRun | null;
  readonly previous: readonly PreviousTurn[];
}

/**
 * What the reason of an intervention is checked against (2.7, D-065), read only for an intervention:
 * the last change of the attempt, the thresholds of its exercise, its events and the last turn the
 * student asked for.
 */
export interface AttemptActivity {
  readonly updatedAt: string;
  readonly thresholds: ReasonThresholds;
  /**
   * The events the server records (runs, interventions, hints and the submission) and the latest of
   * the browser that is activity (a paste or a return to the tab): a flood of these must not hide
   * the earlier interventions, and their times can only make the student look busier (D-090).
   */
  readonly events: readonly AttemptEvent[];
  /** The last question or hint, as in the browser (D-088); null without one. */
  readonly lastTurnAt: string | null;
}

/** An answer already recorded for a request, to give it back to a retry. */
export interface RecordedAnswer {
  readonly id: string;
  readonly attemptId: string;
  readonly hintLevel: HintLevel;
  readonly emotion: Emotion;
  readonly intensity: Intensity;
  readonly transcript: string;
  readonly elusion: boolean;
  readonly actions: readonly ToolRequest[];
  /** What gave it, sent again with it (7.4k5). */
  readonly answeredBy: AnsweredBy;
}

/** What is kept of an answer: `answer` is null when the tutor chose to keep quiet. */
export interface NewAnswer {
  readonly attemptId: string;
  readonly requestId: string;
  readonly trigger: TutorTrigger;
  readonly hintLevel: HintLevel;
  readonly studentMessage: string | null;
  readonly answer: ModelAnswer | null;
  readonly promptVersion: string;
  readonly model: string;
  /** Answers of the model the validator turned down before this one: 0 to 2 (D-044). */
  readonly rejected: number;
  /** Why the tutor stepped in: only for an intervention, and required (2.7). */
  readonly reason?: ProactiveReason;
  /** How a question arrived (7.4i1): only for a question, and none from a page loaded before. */
  readonly channel?: TutorChannel;
  /** When the request arrived: its process event takes this time, not that of the answer (D-090). */
  readonly askedAt: string;
}

/**
 * Whether the answer was kept, with its id (null if the tutor kept quiet), or why not: the request
 * was answered meanwhile, or the attempt was submitted or deleted.
 */
export type RecordOutcome =
  | { readonly status: 'recorded'; readonly interactionId: string | null }
  | { readonly status: 'duplicate' | 'submitted' | 'not_found' };

/** A turn of the general conversation kept in the account, as the model reads it again (7.4k2). */
export interface GeneralTurn {
  readonly studentMessage: string;
  readonly transcript: string;
  readonly emotion: Emotion;
  readonly intensity: Intensity;
  readonly elusion: boolean;
  readonly actions: readonly ToolRequest[];
}

/**
 * Whose account asks a conversation of the mascot without an attempt, which decides which one it has
 * (7.4o2, D-175): an active student, theirs (D-138); an active teacher, theirs (D-174); nobody else.
 */
export interface GeneralAccount {
  readonly role: 'student' | 'teacher' | 'admin';
  readonly active: boolean;
}

/** An answer of the general conversation already kept, to give it back to a retry. */
export interface RecordedGeneralAnswer {
  readonly id: string;
  readonly userId: string;
  readonly emotion: Emotion;
  readonly intensity: Intensity;
  readonly transcript: string;
  readonly elusion: boolean;
  readonly actions: readonly ToolRequest[];
  /** What gave it, sent again with it (7.4k5). */
  readonly answeredBy: AnsweredBy;
}

/** What is kept of an answer of the general conversation, always with a message. */
export interface NewGeneralAnswer {
  readonly userId: string;
  readonly requestId: string;
  readonly studentMessage: string;
  readonly channel?: TutorChannel;
  readonly answer: ModelAnswer;
  readonly promptVersion: string;
  readonly model: string;
  readonly rejected: number;
}

/** Kept, with its id, or answered meanwhile by a request with the same id. */
export type GeneralRecordOutcome =
  | { readonly status: 'recorded'; readonly interactionId: string }
  | { readonly status: 'duplicate' };

/** The general conversation of the mascot (7.4k2, D-140), with `service_role` (`general_interaction`). */
export interface GeneralStore {
  /**
   * The role of the user and whether their account may use the app (`isOpenAccount`); null if there
   * is no such user.
   */
  accountOf(userId: string): Promise<GeneralAccount | null>;
  /** The latest `limit` turns of the student, oldest first. */
  recentTurns(userId: string, limit: number): Promise<readonly GeneralTurn[]>;
  findGeneralAnswer(requestId: string): Promise<RecordedGeneralAnswer | null>;
  recordGeneralAnswer(answer: NewGeneralAnswer): Promise<GeneralRecordOutcome>;
}

/** What the function reads and writes, with `service_role` (`SupabaseAnswerStore`). */
export interface AnswerStore {
  /** The user of a session token, or `null` if it is not valid. */
  userOf(token: string): Promise<string | null>;
  findAttempt(attemptId: string): Promise<TutorAttempt | null>;
  /**
   * Whether a group of an open class of the student is in exam mode: then none of their tutors
   * answers (`exam_groups_of`, D-150).
   */
  inExamMode(userId: string): Promise<boolean>;
  /** What the reason of an intervention is checked against; `null` if the attempt is gone. */
  findActivity(attemptId: string): Promise<AttemptActivity | null>;
  findAnswer(requestId: string): Promise<RecordedAnswer | null>;
  /** Keeps the queries the model asked for in a request, until the app answers them (2.5e). */
  keepQueries(requestId: string, userId: string, queries: readonly ToolRequest[]): Promise<void>;
  /** The queries the request of the user waits for, taken: once. `null` if it waits for none. */
  takeQueries(requestId: string, userId: string): Promise<readonly ToolRequest[] | null>;
  providerSetting(): Promise<ProviderSetting | null>;
  /** The answer and its process event, all or nothing (`record_tutor_interaction`). */
  recordAnswer(answer: NewAnswer): Promise<RecordOutcome>;
}
