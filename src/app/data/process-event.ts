import type { HintLevel, ProactiveReason } from './tutor';

interface ProcessEventBase<Type extends string, Detail> {
  readonly id: string;
  readonly attemptId: string;
  readonly type: Type;
  readonly timestamp: string;
  readonly detail: Detail;
}

/** Table `process_event`: what the student did, read with a formative purpose (2.8). */
export type ProcessEvent =
  | ProcessEventBase<'run', RunDetail>
  | ProcessEventBase<'submit', null>
  | ProcessEventBase<'hint_requested', { readonly level: HintLevel }>
  /** `reason`: why the tutor stepped in (2.7); `silent`: it kept to itself. */
  | ProcessEventBase<
      'proactive_intervention',
      { readonly silent: boolean; readonly reason: ProactiveReason }
    >
  | ProcessEventBase<'paste', PasteDetail>
  | ProcessEventBase<'focus_lost', null>
  /** `awayMs`: how long the student was out of the window, since its `focus_lost`. */
  | ProcessEventBase<'focus_gained', { readonly awayMs: number }>
  /** The student called the teacher from the workspace, with why (7.4h3). */
  | ProcessEventBase<'help_requested', { readonly reason: HelpReason }>
  /** The student no longer needs the teacher they called. */
  | ProcessEventBase<'help_cancelled', null>;

/** Why a student calls the teacher: a closed list, with nothing to moderate (7.4h3). */
export const HELP_REASONS = ['statement', 'failing', 'tutor', 'other'] as const;
export type HelpReason = (typeof HELP_REASONS)[number];

export type ProcessEventType = ProcessEvent['type'];

/**
 * Text brought from outside the code into the editor: pasted or, with `via: 'drop'`, dragged and
 * dropped (7.4i1). Without `via`, as every paste recorded before.
 */
export interface PasteDetail {
  readonly length: number;
  readonly via?: 'drop';
}

export interface RunDetail {
  readonly passed: number;
  readonly failed: number;
  /** Tests that failed, timed out or threw an error. */
  readonly failedTestIds: readonly string[];
}

/** The only events the browser records: the server records the rest (2.8). */
export type ClientProcessEvent = Extract<
  ProcessEvent,
  { type: 'paste' | 'focus_lost' | 'focus_gained' | 'help_requested' | 'help_cancelled' }
>;

/** Omit applied to each member of a union, so every `type` keeps its own `detail`. */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** A client event before it is stored: the database assigns its id. */
export type NewProcessEvent = DistributiveOmit<ClientProcessEvent, 'id'>;
