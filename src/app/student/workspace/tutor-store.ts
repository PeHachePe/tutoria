import { computed, inject, Injector, linkedSignal, resource, Service, signal } from '@angular/core';
import { Router } from '@angular/router';

import { LanguageService } from '../../core/i18n/language-service';
import { ToolRegistry } from '../../core/tools/app-tool';
import { AttemptService } from '../../data/attempt-service';
import {
  type AnsweredBy,
  answerHintLevel,
  type GeneralInteraction,
  MAX_SESSION_TRANSCRIPT_LENGTH,
  SESSION_TURNS,
  type SessionTurn,
  type Emotion,
  EMOTION_REACTIONS,
  type HintLevel,
  type Intensity,
  type ProactiveReason,
  reachedHintLevel,
  type ReactionKind,
  type ToolRequest,
  type ToolResult,
  type TutorInteraction,
  type TutorEvent,
  type TutorChannel,
  type TutorTrigger,
} from '../../data/tutor';
import type { ProcessEvent } from '../../data/process-event';
import { DataError } from '../../data/data-error';
import { TutorService } from '../../data/tutor-service';
import { isDisplayTool, TUTOR_TOOL } from '../../data/tutor/tutor-tools';
import type { LineMark } from '../../shared/code-editor/line-mark';
import type { Reaction } from '../../shared/reactions/reaction';
import { MASCOT_AREA, type MascotQuestion, type ModelPrivacy } from '../../mascot/mascot-area';
import { SessionConversation } from '../../mascot/session-conversation';
import { EXAM_MODE } from '../exam-mode/exam-mode';
import { AttemptStore } from './attempt-store';
import { hintWaitEnd } from './tutor/hint-wait';

/** What the history loads instead of an attempt: the general conversation of the student (D-139). */
const GENERAL_CONVERSATION = 'general';
/** Or, when the student chose not to keep it in their account, the one of this session (D-140). */
const SESSION_CONVERSATION = 'session';

/** Where an answer is: arriving, complete, or lost on the way. */
export type TurnStatus = 'answering' | 'done' | 'failed';

/**
 * Where an action of the tutor is (2.5e): waiting for the student's button, running, done, failed,
 * undone, or of an earlier visit, which is never run again.
 */
export type ActionStatus = 'pending' | 'running' | 'done' | 'failed' | 'undone' | 'past';

/** What the tutor does with one of its tools in an answer (2.5e). */
export interface TurnAction {
  readonly call: ToolRequest;
  readonly status: ActionStatus;
  /** What the tool gave, once done: what `updateSettings` changed, to undo it. */
  readonly result?: unknown;
}

/** The parts of the screen the tutor can point at (`pointAt`, 2.5e). */
export interface Pointer {
  readonly target: 'example' | 'failingTest' | 'hiddenTests';
  /** The example of the statement, from 1. */
  readonly example?: number;
  /** A new one each time, so pointing twice at the same place shows it again. */
  readonly id: string;
}

/**
 * Whether an action waits for the student's button: opening another page and changing the language,
 * which reloads it. The rest only change what the screen shows, or a setting that can be undone,
 * and run as soon as the answer is whole (2.5e).
 */
export function waitsForStudent(call: ToolRequest): boolean {
  const tool = TUTOR_TOOL[call.name as keyof typeof TUTOR_TOOL];
  return tool?.use !== 'view' || (call.name === 'updateSettings' && 'language' in call.arguments);
}

/** One exchange with the tutor: what the student asked, if anything, and the tutor's answer. */
export interface TutorTurn {
  readonly id: string;
  /**
   * The id the server kept the answer under (7.4i4): the same as `id` in a turn that was loaded,
   * and the one its `done` brings in a turn of this visit. None while it is still arriving, or
   * when nothing was kept of it.
   */
  readonly interactionId?: string;
  /** «¿Te ha ayudado?» (7.4i4, D-152): what the student said of the answer; none while nothing. */
  readonly helpful?: boolean;
  readonly trigger: TutorTrigger;
  /** Why the tutor stepped in, for an intervention of this visit (2.7). */
  readonly reason?: ProactiveReason;
  /** What the student wrote; null for a hint or an intervention of the tutor. */
  readonly studentMessage: string | null;
  /** How the question arrived (7.4i1): none for a hint, an intervention or an older question. */
  readonly channel?: TutorChannel;
  /** The answer, which grows while it arrives. */
  readonly answer: string;
  /** Decided by the server (2.6): null until its `meta` arrives. */
  readonly hintLevel: HintLevel | null;
  readonly emotion: Emotion | null;
  readonly intensity: Intensity | null;
  /** The reaction the tutor chose, or the one of its emotion. */
  readonly reaction: ReactionKind | null;
  /** The student asked for the solution: the chat offers what does help (D-044). */
  readonly elusion: boolean;
  readonly createdAt: string;
  readonly status: TurnStatus;
  /** Why it failed, to say so. */
  readonly error?: unknown;
  /** Asked in this visit: its answer is read aloud and counts as new. The past is not. */
  readonly fresh: boolean;
  /** What the tutor does with its tools in this answer (2.5e). */
  readonly actions: readonly TurnAction[];
  /** The queries of the student's data the tutor made before answering (2.5e). */
  readonly queried: readonly string[];
  /**
   * What those queries gave, as they went to the tutor (7.4k5): «Informar de un problema» sends them,
   * to tell wrong data from a wrong answer. None for a past turn: they are not kept.
   */
  readonly queryResults?: readonly ToolResult[];
  /** The version of the prompt and the model that answered (7.4k5): none if not known. */
  readonly answeredBy?: AnsweredBy;
}

/**
 * The conversation with the tutor in the workspace (4.5), shared by the chat, the reactions (1.8), the
 * voice (6.1) and the proactive tutor (6.2). It loads the past turns of the attempt, sends each
 * question or hint with the latest code and writes the answer as its events arrive (2.6). The
 * server decides the hint level; the store only shows it. Since 2.5e, it also runs the tools the
 * tutor asks for: the queries before it answers, and its actions once the answer is whole, or when
 * the student presses their button; and it keeps where the tutor marks the code and points.
 *
 * Without an attempt, provided by an area, it is its general conversation (7.4k, D-139): outside any
 * exercise, with the tools of the area and no hints, interventions or code. The workspace provides
 * its own, which hides that one inside it. Whatever differs between the student's and the teacher's
 * (7.4o, D-174), it asks the area for (`MASCOT_AREA`): it never knows whose it is.
 */
@Service({ autoProvided: false }) // provided by the area and by the workspace route, with its attempt
export class TutorStore {
  private readonly tutor = inject(TutorService);
  private readonly attempts = inject(AttemptService);
  /** The attempt the conversation is about; none in the general conversation. */
  private readonly attemptStore = inject(AttemptStore, { optional: true });
  private readonly tools = inject(ToolRegistry);
  private readonly language = inject(LanguageService).locale;

  /** The general conversation, outside any exercise: no hints, interventions or code (D-139). */
  readonly general = this.attemptStore === null;

  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  /** The area of the general conversation (7.4o): where it goes and what it keeps; none in an exercise. */
  private readonly area = this.general ? inject(MASCOT_AREA) : null;
  /** What the model must not see of the area, changed on the way out and back (D-174). */
  private readonly privacy: ModelPrivacy | undefined = this.area?.privacy;

  /**
   * The conversation is kept in the account: always in an exercise; in the general one, as its area
   * says: the student's unless they chose to keep it only in this session (7.4k2, D-140), never the
   * teacher's (D-174).
   */
  readonly kept = computed(() => this.area?.kept() ?? true);

  private readonly attemptId = computed(() => this.attemptStore?.attempt()?.id);

  /**
   * The past turns of the attempt, which load again for each exercise, or of the general
   * conversation, with the events of the attempt (none in the general one).
   */
  private readonly history = resource({
    params: () =>
      this.general ? (this.kept() ? GENERAL_CONVERSATION : SESSION_CONVERSATION) : this.attemptId(),
    loader: async ({ params }) => {
      if (params === SESSION_CONVERSATION) {
        return {
          turns: this.sessionConversation().read(this.storage()).map(pastGeneralTurn),
          events: [],
        };
      }
      if (params === GENERAL_CONVERSATION) {
        const interactions = await this.tutor.conversation();
        return { turns: interactions.map(pastGeneralTurn), events: [] };
      }
      const { interactions, events } = await this.attempts.history(params);
      return { turns: interactions.map(pastTurn), events };
    },
  });

  /** The loaded turns and those asked since: a new attempt starts from its own history. */
  private readonly turnsState = linkedSignal<TutorTurn[]>(() =>
    this.history.hasValue() ? [...this.history.value().turns] : [],
  );

  readonly turns = this.turnsState.asReadonly();

  /** The process events loaded with the conversation, for the proactive tutor (2.7); none until then. */
  readonly loadedEvents = computed<readonly ProcessEvent[]>(() =>
    this.history.hasValue() ? this.history.value().events : [],
  );

  /**
   * The question the student is writing, kept here so it outlives the field: folding the tutor,
   * moving it or switching tabs on a phone destroys the field, not what was written.
   */
  private readonly draftState = signal('');
  readonly draft = this.draftState.asReadonly();
  /** A question half written: the tutor does not step in (2.7). Only text counts, not the focus. */
  readonly drafting = computed(() => this.draftState().trim() !== '');
  /** Whether any part of the question being written was dictated. */
  private readonly draftDictatedState = signal(false);
  /** How the question being written would arrive if it were sent now (7.4i1). */
  readonly draftChannel = computed<TutorChannel>(() =>
    this.draftDictatedState() ? 'dictated' : 'typed',
  );

  /** The answer whose rating the server did not take (7.4i4), so the chat says so; none if all went well. */
  private readonly ratingFailedState = signal<string | null>(null);
  readonly ratingFailed = this.ratingFailedState.asReadonly();

  /** The answers on their way, with their actions: what `settled()` waits for. */
  private readonly inFlight = new Set<Promise<boolean>>();

  /** An intervention is on its way: unseen until its first words arrive. */
  private readonly interveningState = signal(false);
  readonly intervening = this.interveningState.asReadonly();

  /** The lines of the code the tutor marked (`highlightLines`); none in another exercise. */
  private readonly marksState = linkedSignal<readonly LineMark[]>(() => {
    this.attemptId();
    return [];
  });
  readonly marks = this.marksState.asReadonly();

  /** Where the tutor points on the screen (`pointAt`); nowhere in another exercise. */
  private readonly pointerState = linkedSignal<Pointer | null>(() => {
    this.attemptId();
    return null;
  });
  readonly pointer = this.pointerState.asReadonly();

  readonly loading = this.history.isLoading;
  readonly loadError = computed(() => this.history.error());
  /** A submitted attempt keeps its conversation, but gets no more help (2.4). */
  readonly readonly = computed(() => this.attemptStore?.readonly() ?? false);
  /** The exam mode of the area (D-150); none in a teacher's try. */
  private readonly examMode = inject(EXAM_MODE, { optional: true });
  /** An exam switched every tutor of the student off: nothing is sent, not even an intervention. */
  readonly off = computed(() => this.examMode?.on() ?? false);
  readonly answering = computed(() =>
    this.turnsState().some((turn) => turn.status === 'answering'),
  );
  /**
   * The code is longer than the server takes (2.10): the tutor would reject it too, so nothing is
   * asked until it is shorter, and the chat says why (7.2b).
   */
  readonly codeTooLong = computed(() => this.attemptStore?.codeTooLong() ?? false);
  readonly canAsk = computed(
    () =>
      this.history.hasValue() &&
      !this.readonly() &&
      !this.off() &&
      !this.answering() &&
      !this.codeTooLong(),
  );

  /** The level «Pedir pista» has reached in this attempt: 0 before the first hint. */
  readonly hintLevel = computed(() => reachedHintLevel(this.turnsState()));
  /**
   * When «Pedir pista» may be pressed again, in milliseconds, or null: after a hint the student has
   * a moment to try it (7.4n1, D-157). The panel counts it down and applies it; a teacher's preview
   * does not wait.
   */
  readonly hintWaitEnd = computed(() => hintWaitEnd(this.turnsState()));
  /** What the next hint will be: one level more, up to the most concrete, as the server decides. */
  readonly nextHintLevel = computed(() => answerHintLevel('hint', this.turnsState()));

  private readonly freshAnswers = computed(() =>
    this.turnsState().filter((turn) => turn.fresh && turn.status === 'done'),
  );
  /**
   * The last answer that arrived whole in this visit, so a tab or the folded mascot can say there is
   * a new one: by its id, as each exercise has a conversation of its own (6.2d).
   */
  readonly latestAnswerId = computed(() => this.freshAnswers().at(-1)?.id ?? null);
  /**
   * The last answer the student had in sight, by its id: kept with the conversation, so the mascot
   * of the area, made again on coming back from an exercise, does not show it as new (7.4k3).
   */
  private readonly seenAnswerIdState = signal<string | null>(null);
  readonly seenAnswerId = this.seenAnswerIdState.asReadonly();
  /** The last answer that arrived whole, read aloud once: never the chunks while they arrive. */
  readonly announcement = computed(() => this.freshAnswers().at(-1)?.answer ?? '');
  /**
   * The last answer turned down a request for the solution: the chat offers a hint or the statement
   * under it, so the refusal leads somewhere (D-044). Not once the attempt is submitted.
   */
  readonly offersHelp = computed(() => {
    const last = this.turnsState().at(-1);
    // Outside an exercise there is no hint to offer: its answer already leads to the exercises
    return !this.general && !this.readonly() && last?.status === 'done' && last.elusion;
  });

  /**
   * The reaction of the answer still arriving, known from its `meta`: the overlay loads its emoji
   * while the text arrives, so it is ready when the answer is complete.
   */
  readonly upcomingReaction = computed<Reaction | null>(
    () => {
      const arriving = this.turnsState().find(
        (turn) => turn.status === 'answering' && turn.reaction && turn.intensity,
      );
      return arriving?.reaction && arriving.intensity
        ? { id: arriving.id, kind: arriving.reaction, intensity: arriving.intensity }
        : null;
    },
    { equal: (a, b) => a?.id === b?.id },
  );
  /**
   * The emotion of the last answer that arrived whole, for the floating reactions (1.8). Its `meta`
   * comes first, but it plays at the end: an answer lost halfway or an intervention the tutor keeps
   * to itself must not react. The past turns never do. The tutor stepping in to help, which the
   * student did not ask for, reacts in reduced, so the screen does not fill up; an achievement, in
   * full (6.2d).
   */
  readonly reaction = computed<Reaction | null>(
    () => {
      const last = this.freshAnswers().at(-1);
      if (!last?.reaction || !last.intensity) return null;
      const reaction = { id: last.id, kind: last.reaction, intensity: last.intensity };
      const helping = last.trigger === 'proactive' && last.reason !== 'achievement';
      return helping ? { ...reaction, reduced: true } : reaction;
    },
    // The same answer is the same reaction: a new object for it would play it again
    { equal: (a, b) => a?.id === b?.id },
  );

  /**
   * Asks a question in the student's words. True once its answer is whole in the conversation; false
   * if it was not sent, failed, the tutor kept quiet or another exercise was opened meanwhile.
   */
  ask(message: string, channel: TutorChannel): Promise<boolean> {
    const question = message.trim();
    return question ? this.send('question', question, channel) : Promise.resolve(false);
  }

  /** Asks for a hint: the server raises the level (2.6). True once its answer is whole, as `ask()`. */
  requestHint(): Promise<boolean> {
    return this.send('hint');
  }

  /**
   * Sends again what a failed turn asked, in its place and with its id: if the server had recorded
   * it before the answer was lost, it gives that answer back instead of a new one (2.6).
   */
  async retry(turnId: string): Promise<void> {
    const failed = this.turnsState().find((turn) => turn.id === turnId);
    if (failed?.status !== 'failed') return;
    this.turnsState.update((turns) => turns.filter((turn) => turn.id !== turnId));
    await this.send(failed.trigger, failed.studentMessage ?? undefined, failed.channel, turnId);
  }

  reload(): void {
    this.history.reload();
  }

  /** The tutor came into sight, or went out of it: its last answer is seen. */
  markAnswersSeen(): void {
    this.seenAnswerIdState.set(this.latestAnswerId());
  }

  /**
   * What the question field holds: the composer tells it as the student writes or dictates, and
   * whether this change was dictated. Once a part is dictated, the question is dictated even if it
   * is then retouched by hand; an empty field starts again (7.4i1).
   */
  setDraft(text: string, dictated = false): void {
    this.draftState.set(text);
    if (text.trim() === '') this.draftDictatedState.set(false);
    else if (dictated) this.draftDictatedState.set(true);
  }

  /**
   * The tutor steps in on its own, for a reason the proactive tutor found (2.7). Its turn only shows
   * with its first words: if the tutor keeps quiet, the request fails (429 too), the student asked
   * meanwhile and is still being answered, or `stillWanted` says no at that moment (the student
   * started writing, say), nothing is left, neither turn nor notice nor reaction. True if the
   * tutor spoke.
   */
  intervene(reason: ProactiveReason, stillWanted: () => boolean = () => true): Promise<boolean> {
    return this.track(this.interveneNow(reason, stillWanted));
  }

  /**
   * Resolves once no answer is on its way, a question, a hint or an intervention, with the actions
   * that run by themselves: the proactive tutor waits for it to celebrate (7.1a3).
   */
  async settled(): Promise<void> {
    while (this.inFlight.size > 0) {
      await Promise.allSettled(this.inFlight);
    }
  }

  private async interveneNow(
    reason: ProactiveReason,
    stillWanted: () => boolean,
  ): Promise<boolean> {
    const attempt = this.attemptStore?.attempt();
    if (!attempt || !this.canAsk() || this.interveningState()) return false;
    this.interveningState.set(true);
    const id = crypto.randomUUID();
    const drop = () => this.turnsState.update((turns) => turns.filter((turn) => turn.id !== id));
    let meta: Partial<TutorTurn> = {};
    let shown = false;
    try {
      const events = this.tutor.ask({
        requestId: id,
        attemptId: attempt.id,
        kind: 'proactive',
        reason,
        code: attempt.currentCode,
        language: this.language,
      });
      for await (const event of events) {
        if (event.type === 'meta') meta = metaChange(event);
        if (event.type === 'done') {
          if (event.silent) {
            drop();
            return false;
          }
          const { answeredBy } = event;
          if (shown && answeredBy) this.patch(id, () => ({ answeredBy }));
        }
        if (event.type !== 'delta') continue;
        if (!shown) {
          // Another exercise has its own conversation, and a question asked meanwhile goes first
          if (this.attemptId() !== attempt.id || this.answering() || !stillWanted()) return false;
          this.turnsState.update((turns) => [
            ...turns,
            { ...newTurn(id, 'proactive', null), reason, ...meta },
          ]);
          shown = true;
        }
        this.patch(id, (turn) => ({ answer: turn.answer + event.text }));
      }
    } catch (error) {
      drop();
      // An intervention shows nothing when it fails, but the area learns the tutor is off (D-150)
      if (error instanceof DataError && error.kind === 'tutor_off') this.examMode?.check();
      return false;
    } finally {
      this.interveningState.set(false);
    }
    if (!shown) return false;
    this.patch(id, () => ({ status: 'done' }));
    return this.finish(id);
  }

  /** Marks lines of the code with a note, or clears them with none (2.5e). */
  mark(lines: readonly LineMark[]): void {
    this.marksState.set(lines);
  }

  /** The student edited the code: the marks were about the code as it was. */
  clearMarks(): void {
    if (this.marksState().length > 0) this.marksState.set([]);
  }

  /** Draws attention to a part of the screen (2.5e). */
  pointAt(target: Pointer['target'], example?: number): void {
    this.pointerState.set({
      target,
      ...(example === undefined ? {} : { example }),
      id: crypto.randomUUID(),
    });
  }

  /** The student pressed the button of an action the tutor offered, or tries it again (2.5e). */
  async runAction(turnId: string, index: number): Promise<void> {
    const action = this.actionAt(turnId, index);
    if (action?.status !== 'pending' && action?.status !== 'failed') return;
    await this.run(turnId, index, action.call);
  }

  /** «Deshacer»: the settings the tutor changed go back to how they were (2.5e). */
  async undoAction(turnId: string, index: number): Promise<void> {
    const action = this.actionAt(turnId, index);
    const previous = (action?.result as { readonly previous?: object } | undefined)?.previous;
    if (action?.status !== 'done' || action.call.name !== 'updateSettings' || !previous) return;
    const run = await this.tools.run('updateSettings', previous);
    if (run.ok) this.patchAction(turnId, index, { status: 'undone' });
  }

  private actionAt(turnId: string, index: number): TurnAction | undefined {
    return this.turnsState().find((turn) => turn.id === turnId)?.actions[index];
  }

  private async run(turnId: string, index: number, call: ToolRequest): Promise<void> {
    this.patchAction(turnId, index, { status: 'running' });
    const run = await this.tools.run(call.name, call.arguments);
    this.patchAction(
      turnId,
      index,
      run.ok ? { status: 'done', result: run.result } : { status: 'failed' },
    );
  }

  private patchAction(turnId: string, index: number, change: Partial<TurnAction>): void {
    this.turnsState.update((turns) =>
      turns.map((turn) =>
        turn.id === turnId
          ? {
              ...turn,
              actions: turn.actions.map((action, at) =>
                at === index ? { ...action, ...change } : action,
              ),
            }
          : turn,
      ),
    );
  }

  /**
   * The queries the tutor asked for, run here: what each one gave, or why it could not (2.5e). Run
   * with what the area hid back in place, and sent with the arguments as the model asked for them,
   * which the server compares (D-174).
   */
  private query(calls: readonly ToolRequest[]): Promise<ToolResult[]> {
    return Promise.all(
      calls.map(async (call) => {
        const run = await this.tools.run(call.name, this.incoming(call.arguments));
        return { ...call, result: run.ok ? run.result : { error: run.error } };
      }),
    );
  }

  /**
   * A question of the general conversation, through its area: first what the model must not see is
   * changed, in the question, the turns of the session and the data of the queries (D-174).
   */
  private async *converse(question: MascotQuestion): AsyncGenerator<TutorEvent> {
    const area = this.area as NonNullable<typeof this.area>;
    const privacy = this.privacy;
    if (privacy) {
      await privacy.prepare();
      question = {
        ...question,
        message: privacy.outgoingText(question.message),
        ...(question.session
          ? {
              session: question.session.map((turn) => ({
                ...turn,
                studentMessage: privacy.outgoingText(turn.studentMessage),
                transcript: privacy.outgoingText(turn.transcript),
              })),
            }
          : {}),
        ...(question.results
          ? {
              results: question.results.map((result) => ({
                ...result,
                result: privacy.outgoingData(result.result),
              })),
            }
          : {}),
      };
    }
    yield* area.converse(question);
  }

  /** What comes from the model, with what the area hid back in its place (D-174). */
  private incoming<T>(value: T): T {
    return this.privacy ? this.privacy.incoming(value) : value;
  }

  /** Where the area keeps its conversation of this session in the tab. */
  private storage(): string {
    return (this.area as NonNullable<typeof this.area>).storage;
  }

  /**
   * Sends the request with the code as it is now, unsaved changes included, and writes the answer as
   * it arrives. Another exercise opened meanwhile has a conversation of its own, where this turn no
   * longer exists, so its late events change nothing. The id of the turn is the id of the request.
   * True once the answer is whole in the conversation.
   */
  private send(
    kind: TutorTrigger,
    message?: string,
    channel?: TutorChannel,
    id?: string,
  ): Promise<boolean> {
    return this.track(this.sendNow(kind, message, channel, id));
  }

  private async sendNow(
    kind: TutorTrigger,
    message?: string,
    channel?: TutorChannel,
    id: string = crypto.randomUUID(),
  ): Promise<boolean> {
    const attempt = this.attemptStore?.attempt();
    // An exercise sends its code; the general conversation, only questions: it has no hints (D-139)
    const target = attempt
      ? { attempt }
      : this.general && message !== undefined
        ? { message }
        : null;
    if (!target || !this.canAsk()) return false;
    // Outside an exercise, the page the user is on when they ask (7.4k2, D-143)
    const page = target.attempt ? undefined : this.area?.pageAt(this.router.url);
    this.turnsState.update((turns) => [
      ...turns,
      { ...newTurn(id, kind, message ?? null), channel },
    ]);
    const patch = (change: (turn: TutorTurn) => Partial<TutorTurn>) => this.patch(id, change);

    try {
      const request = (results?: readonly ToolResult[]): AsyncIterable<TutorEvent> => {
        const asked = results ? { results } : {};
        return target.attempt
          ? this.tutor.ask({
              requestId: id,
              attemptId: target.attempt.id,
              kind,
              message,
              channel,
              code: target.attempt.currentCode,
              language: this.language,
              ...asked,
            })
          : this.converse({
              requestId: id,
              message: target.message,
              channel,
              language: this.language,
              ...asked,
              // Kept only in this session: the tutor reads its latest turns with the question
              ...(this.kept() ? {} : { session: this.sessionTurns(id) }),
              ...(page ? { page } : {}),
            });
      };
      // The tutor may ask for data of the student first: they are read here and the same request
      // goes again with them, once (2.5e)
      let results: readonly ToolResult[] | undefined;
      // What the model wrote, as it arrives: the answer is that with what the area hid back (D-174)
      let written = '';
      for (;;) {
        let queries: readonly ToolRequest[] = [];
        for await (const event of request(results)) {
          switch (event.type) {
            case 'query':
              queries = event.calls;
              break;
            case 'meta':
              // No level outside an exercise: it has no hints
              patch(() => ({
                ...metaChange(this.incoming(event), (call) =>
                  Boolean(this.area?.goesWhereItIs(call, page)),
                ),
                ...(attempt ? {} : { hintLevel: null }),
              }));
              break;
            case 'delta':
              written += event.text;
              patch(() => ({ answer: this.incoming(written) }));
              break;
            case 'done':
              if (event.silent) {
                // The tutor chose not to step in: nothing to show (2.7)
                this.turnsState.update((turns) => turns.filter((turn) => turn.id !== id));
              } else {
                const { answeredBy, interactionId } = event;
                patch(() => ({
                  ...(answeredBy ? { answeredBy } : {}),
                  // Kept by the server under its own id: only then can the student rate it (7.4i4)
                  ...(interactionId ? { interactionId } : {}),
                }));
              }
              break;
          }
        }
        if (queries.length === 0 || results) break;
        const names = queries.map((call) => call.name);
        patch(() => ({ queried: names }));
        results = await this.query(queries);
        const queryResults = results;
        patch(() => ({ queryResults }));
      }
      patch(() => ({ status: 'done' }));
      if (!this.kept()) this.keepSession();
    } catch (error) {
      if (error instanceof DataError && error.kind === 'tutor_off') {
        // The teacher switched the tutor off before Realtime said so: the area shows it is off,
        // the turn goes and the question is back in the field, as if never sent (D-150)
        this.turnsState.update((turns) => turns.filter((turn) => turn.id !== id));
        if (message !== undefined && !this.drafting()) this.draftState.set(message);
        this.examMode?.check();
        return false;
      }
      // What arrived of the answer is dropped: retrying asks again from the start
      patch(() => ({
        status: 'failed',
        answer: '',
        error,
        actions: [],
        queried: [],
        queryResults: undefined,
      }));
      return false;
    }
    return this.finish(id);
  }

  /**
   * «¿Te ha ayudado?» (7.4i4, D-152): what the student says of an answer of the tutor, or null when
   * they take it back. It shows at once and goes back if the server does not take it: a rating is a
   * gesture at the edge of the conversation, and it never gets in its way.
   */
  async rate(turnId: string, helpful: boolean | null): Promise<void> {
    const turn = this.turnsState().find(({ id }) => id === turnId);
    if (!turn?.interactionId) return;
    const before = turn.helpful;
    this.ratingFailedState.set(null);
    this.patch(turnId, () => ({ helpful: helpful ?? undefined }));
    try {
      await this.attempts.rateAnswer(turn.interactionId, helpful);
    } catch {
      this.patch(turnId, () => ({ helpful: before }));
      this.ratingFailedState.set(turnId);
    }
  }

  /**
   * «Borrar la conversación» (7.4k2, D-140): all of the general conversation, the one kept in the
   * account and the one of this session. Fails if the server could not delete it, and then nothing
   * changes here.
   */
  async clearConversation(): Promise<void> {
    await this.tutor.clearConversation();
    this.sessionConversation().clear(this.storage());
    this.turnsState.set([]);
  }

  /** Where the general conversation of this session is kept: only the general one asks for it. */
  private sessionConversation(): SessionConversation {
    return this.injector.get(SessionConversation);
  }

  /** The latest answered turns of this session, before the one being asked, as the tutor reads them. */
  private sessionTurns(askingId: string): SessionTurn[] {
    return this.turnsState()
      .flatMap((turn): SessionTurn[] =>
        turn.id !== askingId && turn.status === 'done' && turn.studentMessage
          ? [
              {
                studentMessage: turn.studentMessage,
                transcript: turn.answer.slice(0, MAX_SESSION_TRANSCRIPT_LENGTH),
                elusion: turn.elusion,
              },
            ]
          : [],
      )
      .slice(-SESSION_TURNS);
  }

  /** The answered turns, kept in this tab: a reload or an exercise and back still show them. */
  private keepSession(): void {
    this.sessionConversation().save(
      this.storage(),
      this.turnsState().flatMap((turn): GeneralInteraction[] =>
        turn.status === 'done' && turn.studentMessage && turn.emotion && turn.intensity
          ? [
              {
                id: turn.id,
                studentMessage: turn.studentMessage,
                ...(turn.channel ? { channel: turn.channel } : {}),
                transcript: turn.answer,
                emotion: turn.emotion,
                intensity: turn.intensity,
                elusion: turn.elusion,
                ...(turn.actions.length > 0
                  ? { actions: turn.actions.map((action) => action.call) }
                  : {}),
                // Kept in this tab with what answered, for «Informar de un problema» (7.4k5)
                promptVersion: turn.answeredBy?.promptVersion ?? '',
                ...(turn.answeredBy?.model ? { model: turn.answeredBy.model } : {}),
                createdAt: turn.createdAt,
              },
            ]
          : [],
      ),
    );
  }

  /** Keeps `work` among the answers on their way until it ends, for `settled()`. */
  private track(work: Promise<boolean>): Promise<boolean> {
    this.inFlight.add(work);
    const done = () => this.inFlight.delete(work);
    void work.then(done, done);
    return work;
  }

  /** Changes a turn, if it is still in the conversation: another exercise has its own. */
  private patch(id: string, change: (turn: TutorTurn) => Partial<TutorTurn>): void {
    this.turnsState.update((turns) =>
      turns.map((turn) => (turn.id === id ? { ...turn, ...change(turn) } : turn)),
    );
  }

  /**
   * Once the answer is whole, the actions that only change the screen run by themselves (2.5e); what
   * the chat draws is done already (7.4k4b). True if the turn is in the conversation: not if the
   * tutor kept quiet, or if another exercise has its own conversation now.
   */
  private async finish(turnId: string): Promise<boolean> {
    const turn = this.turnsState().find(({ id }) => id === turnId);
    if (!turn) return false;
    for (const [index, action] of turn.actions.entries()) {
      if (action.status === 'pending' && !waitsForStudent(action.call)) {
        await this.run(turnId, index, action.call);
      }
    }
    return true;
  }
}

/** A turn asked in this visit, still waiting for its answer. */
function newTurn(id: string, trigger: TutorTrigger, studentMessage: string | null): TutorTurn {
  return {
    id,
    trigger,
    studentMessage,
    answer: '',
    hintLevel: null,
    emotion: null,
    intensity: null,
    reaction: null,
    elusion: false,
    createdAt: new Date().toISOString(),
    status: 'answering',
    fresh: true,
    actions: [],
    queried: [],
  };
}

/**
 * What the `meta` of an answer decides of its turn: level, emotion, reaction and actions (2.6), but
 * those that only go where the user already is (7.4k2, D-143).
 */
function metaChange(
  event: Extract<TutorEvent, { type: 'meta' }>,
  goesWhereItIs: (call: ToolRequest) => boolean = () => false,
): Partial<TutorTurn> {
  return {
    hintLevel: event.hintLevel,
    emotion: event.emotion,
    intensity: event.intensity,
    reaction: event.reaction ?? EMOTION_REACTIONS[event.emotion],
    elusion: event.elusion ?? false,
    // What the chat draws runs nothing: it is done as it arrives (7.4k4b)
    actions: (event.actions ?? [])
      .filter((call) => !goesWhereItIs(call))
      .map((call) => ({
        call,
        status: isDisplayTool(call.name) ? ('done' as const) : ('pending' as const),
      })),
  };
}

/** What a past turn needs of an interaction kept, of an attempt or of the general conversation. */
type PastInteraction = Omit<TutorInteraction, 'attemptId' | 'hintLevel'> & {
  readonly hintLevel: TutorInteraction['hintLevel'] | null;
};

/** The general conversation has no hints: every turn is a question, without a level (D-139). */
function pastGeneralTurn(interaction: GeneralInteraction): TutorTurn {
  return pastTurn({ ...interaction, trigger: 'question', hintLevel: null });
}

function pastTurn(interaction: PastInteraction): TutorTurn {
  return {
    id: interaction.id,
    interactionId: interaction.id,
    ...(interaction.helpful === undefined ? {} : { helpful: interaction.helpful }),
    trigger: interaction.trigger,
    studentMessage: interaction.studentMessage,
    channel: interaction.channel,
    answer: interaction.transcript,
    hintLevel: interaction.hintLevel,
    emotion: interaction.emotion,
    intensity: interaction.intensity,
    // The past never reacts, so it does not need to know how
    reaction: null,
    elusion: interaction.elusion,
    createdAt: interaction.createdAt,
    status: 'done',
    fresh: false,
    // What it did then is not done again
    actions: (interaction.actions ?? []).map((call) => ({ call, status: 'past' })),
    queried: [],
    // An answer kept in a tab before 7.4k5 does not say what wrote it
    ...(interaction.promptVersion
      ? {
          answeredBy: {
            promptVersion: interaction.promptVersion,
            ...(interaction.model ? { model: interaction.model } : {}),
          },
        }
      : {}),
  };
}
