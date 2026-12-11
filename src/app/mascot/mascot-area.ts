import { InjectionToken, type Signal } from '@angular/core';

import type { AppLocale } from '../core/i18n/locale';
import type { SessionTurn, ToolRequest, ToolResult, TutorChannel, TutorEvent } from '../data/tutor';

/*
 * The general conversation of the mascot, outside any exercise, belongs to an area: the student's
 * (7.4k, D-138) or the teacher's (7.4o, D-174). The mascot, its panel and `TutorStore` are the same
 * in both, and ask the area for whatever differs through this contract, which knows neither of them:
 * the lint keeps `mascot/` from importing `student/` or `teacher/`. So no piece of the conversation
 * ever asks who the user is; each area provides what it is, and the server decides by the account.
 */

/** A question of the general conversation, as `TutorStore` hands it to its area. */
export interface MascotQuestion {
  /** Chosen for each turn and sent again with a retry (2.6). */
  readonly requestId: string;
  readonly message: string;
  readonly channel?: TutorChannel;
  readonly language: AppLocale;
  /** What the queries the tutor asked for gave, run by the app (2.5e). */
  readonly results?: readonly ToolResult[];
  /** Its latest turns in the tab, when the conversation is not kept in the account (D-140). */
  readonly session?: readonly SessionTurn[];
  /** The page of the area the user is on, from `pageAt()`. */
  readonly page?: string;
}

/**
 * What leaves the tab for the model, and what comes back from it (D-174): the teacher's area changes
 * the names of the students for an alias on the way out and back on the way in. Without it, all goes
 * as it is: the student only sends what is their own.
 */
export interface ModelPrivacy {
  /** Before a question goes out: reads what it needs, such as the names it must hide. */
  prepare(): Promise<void>;
  /** A text the user wrote or saw: the question, the turns of the session. */
  outgoingText(text: string): string;
  /** What a query gave, before it goes out. */
  outgoingData(value: unknown): unknown;
  /** The answer of the model, or the arguments of its calls, with what it hid back in its place. */
  incoming<T>(value: T): T;
}

/** How the chat says what the tutor did with a tool that is not the student's (7.4o). */
export interface ToolLabels {
  /** What a query looked up, as in «Ha consultado …»; undefined if it is not one of the area's. */
  query(name: string): string | undefined;
  /** The button of an action that waits for the user. */
  button(call: ToolRequest): { readonly icon: string; readonly text: string } | undefined;
  /** What an action did, once done. */
  done(call: ToolRequest, result?: unknown): string | undefined;
}

/** The welcome beside the folded mascot the first time, which no AI writes (D-138). */
export interface MascotWelcome {
  readonly text: string;
  readonly seen: Signal<boolean>;
  markSeen(): void;
}

/** What the general conversation of an area is: where it goes, what it keeps and how it greets. */
export interface MascotArea {
  /** Kept in the account (the student chose so, D-140), or only in this tab. */
  readonly kept: Signal<boolean>;
  /**
   * Its own place in the storage of the tab, so two areas never read each other's conversation on a
   * shared computer.
   */
  readonly storage: string;
  /** The page of the area at that address, if the tutor can open it; sent with each question. */
  pageAt(url: string): string | undefined;
  /** Sends a question: each area has its own request, and the server checks who asks. */
  converse(question: MascotQuestion): AsyncIterable<TutorEvent>;
  /** Whether an action would only take the user where they already are (D-143): it is dropped. */
  goesWhereItIs(call: ToolRequest, page: string | undefined): boolean;
  /** Above the empty chat and the conversation: what it is for. */
  readonly intro: string;
  /** The questions the empty chat suggests. */
  readonly suggestions: readonly string[];
  /** What it changes before the model sees it; none if nothing (D-174). */
  readonly privacy?: ModelPrivacy;
  /** The first time, a welcome; none if the area has nothing to remember it with. */
  readonly welcome?: MascotWelcome;
  /** How the chat says what its own tools did; the student's are known to it. */
  readonly labels?: ToolLabels;
}

/** Provided by each area that has a mascot: the student's (`student.routes.ts`) and the teacher's. */
export const MASCOT_AREA = new InjectionToken<MascotArea>('MASCOT_AREA');
