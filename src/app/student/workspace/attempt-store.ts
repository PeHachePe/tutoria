import { computed, DestroyRef, inject, resource, Service, signal } from '@angular/core';

import { AuthStore } from '../../auth/auth-store';
import type { Attempt, RunResult } from '../../data/attempt';
import { AttemptService } from '../../data/attempt-service';
import { isCodeTooLong } from '../../data/code-runner/run-limits';
import { CodeRunnerService } from '../../data/code-runner-service';
import { createDebouncer } from '../../shared/create-debouncer';
import type { Reaction } from '../../shared/reactions/reaction';
import { clearDraft, readDraft, saveDraft } from './code-draft';
import { EditingTab } from './editing-tab';
import { runReaction } from './run-reaction';

/** The code is saved once the student stops typing for this long (4.5). */
const AUTOSAVE_DELAY_MS = 800;

/**
 * Where the code stands against the server: `pending` while the autosave waits for the student to
 * stop typing, `saving` while the answer is on its way, `saved` once the latest code is there, and
 * `error` if the last save failed. `idle` before the first change.
 */
/** `too_long`: past `MAX_CODE_LENGTH`, the code is not sent, as the server would reject it. */
export type SaveStatus = 'idle' | 'pending' | 'saving' | 'saved' | 'error' | 'too_long';

/** An action of the student that failed, kept to show its message and retry it. */
export interface ActionError {
  readonly action: 'run' | 'submit' | 'retry';
  readonly error: unknown;
}

/**
 * The attempt the student is working on, shared by the editor, the results, «Entregar» and the
 * tutor (4.5). Provided by the workspace route, so it lives while the student is on an exercise.
 * The runner and the attempt service decide the status (2.4); the store only reflects it.
 */
@Service({ autoProvided: false })
export class AttemptStore {
  private readonly attempts = inject(AttemptService);
  private readonly runner = inject(CodeRunnerService);
  private readonly tabs = inject(EditingTab);
  private readonly autosave = createDebouncer(AUTOSAVE_DELAY_MS);

  private readonly attemptState = signal<Attempt | undefined>(undefined);
  /** Code the server has, to know whether there is anything left to save. */
  private readonly savedCodeState = signal('');
  /** Attempt with a save on its way: another exercise opened meanwhile is not «Guardando…». */
  private readonly savingIdState = signal<string | undefined>(undefined);
  private readonly saveFailedState = signal(false);
  private readonly changedState = signal(false);
  private readonly lastRunState = signal<RunResult | undefined>(undefined);
  /** Code of the last run, to know whether its results still describe the code. */
  private readonly lastRunCodeState = signal<string | undefined>(undefined);
  /** Attempt with a run or a submission on its way, so a late answer never mixes attempts. */
  private readonly runningIdState = signal<string | undefined>(undefined);
  private readonly submittingIdState = signal<string | undefined>(undefined);
  private readonly actionErrorState = signal<ActionError | undefined>(undefined);
  private readonly draftRestoredState = signal(false);
  private readonly runReactionState = signal<Reaction | null>(null);
  private readonly openedAtState = signal(0);
  private readonly lastEditAtState = signal(0);
  /** The save on its way, which a run waits for before sending the code. */
  private saving: Promise<void> = Promise.resolve();
  /**
   * Assignment and number of the latest `open()`, so an answer that arrives late does not overwrite
   * the new one.
   */
  private openingKey: string | undefined;
  /** The assignment open, whose attempts the selector lists and «Practicar de nuevo» adds to. */
  private assignmentId = '';
  private readonly attemptListState = signal<readonly Attempt[]>([]);
  private readonly retryingState = signal(false);
  /** Another save was asked for while one was on its way: it goes once that one ends. */
  private saveAgain = false;

  readonly attempt = this.attemptState.asReadonly();
  /** The student's attempts at the assignment, by number: the selector of the workspace (2.5c). */
  readonly attemptList = this.attemptListState.asReadonly();
  /** The attempt shown is the latest of the assignment: only it can be practised again. */
  readonly isLatest = computed(() => {
    const attempt = this.attemptState();
    return !!attempt && this.attemptListState().every((other) => other.number <= attempt.number);
  });
  /** A practice after the attempt that counts, which does not change the data of the class. */
  readonly practising = computed(() => (this.attemptState()?.number ?? 1) > 1);
  readonly retrying = this.retryingState.asReadonly();
  /** «Practicar de nuevo»: on the latest attempt, once submitted. */
  readonly canRetry = computed(
    () => this.status() === 'submitted' && this.isLatest() && !this.retryingState(),
  );
  readonly status = computed(() => this.attemptState()?.status ?? 'not_started');
  /** A submitted attempt only shows its code (2.4). */
  readonly readonly = computed(() => this.status() === 'submitted');
  /** Another tab of this browser took the attempt: this one only shows it (D-041). */
  readonly editingElsewhere = this.tabs.elsewhere;
  /** The student can change the code here: an open attempt, not submitted, not taken elsewhere. */
  readonly editable = computed(
    () => !!this.attemptState() && !this.readonly() && !this.editingElsewhere(),
  );

  /** Longer than the server takes (2.10): it is neither saved nor run until it is shorter. */
  readonly codeTooLong = computed(() => isCodeTooLong(this.attemptState()?.currentCode ?? ''));

  readonly hasUnsavedChanges = computed(
    () => (this.attemptState()?.currentCode ?? '') !== this.savedCodeState(),
  );

  readonly saveStatus = computed<SaveStatus>(() => {
    if (this.isCurrent(this.savingIdState())) return 'saving';
    if (this.codeTooLong()) return 'too_long';
    if (this.saveFailedState()) return 'error';
    if (this.hasUnsavedChanges()) return 'pending';
    return this.changedState() ? 'saved' : 'idle';
  });

  /** Results of the last run in this visit: they are not stored, so a reload starts without them. */
  readonly lastRun = this.lastRunState.asReadonly();
  /**
   * What the last run recorded, read after a reload while the status still comes from it (1.5):
   * editing sends the attempt back to `in_progress`, and a run in this visit has its own results.
   */
  private readonly recordedRunResource = resource({
    params: () => {
      const attempt = this.attemptState();
      const fromRun = attempt?.status === 'passed' || attempt?.status === 'tests_failed';
      return fromRun && !this.lastRunState() ? attempt.id : undefined;
    },
    // Only a help: without it, the screen invites to run the tests again
    loader: ({ params }) => this.attempts.lastRun(params).catch(() => null),
  });
  /** The tests passed and in all of the last run before this visit, while its status stands. */
  readonly recordedRun = computed(() => {
    const detail = this.recordedRunResource.hasValue()
      ? this.recordedRunResource.value()
      : undefined;
    if (!detail) return undefined;
    return { passed: detail.passed, total: detail.passed + detail.failed };
  });
  readonly actionError = this.actionErrorState.asReadonly();
  /** How the screen celebrates the last run: every test passing, or more than before (1.8). */
  readonly runReaction = this.runReactionState.asReadonly();
  /**
   * When the attempt was opened in this visit, in ms: the student just arrived, which is activity
   * for the proactive tutor (2.7). 0 without an attempt.
   */
  readonly openedAt = this.openedAtState.asReadonly();
  /** When the student last changed the code in this visit, in ms; 0 before any change. */
  readonly lastEditAt = this.lastEditAtState.asReadonly();
  /** The code came back from the local draft: the server did not have it (D-041). */
  readonly draftRestored = this.draftRestoredState.asReadonly();
  readonly running = computed(() => this.isCurrent(this.runningIdState()));
  readonly submitting = computed(() => this.isCurrent(this.submittingIdState()));

  /** The student changed the code after the last run: its results describe the code before. */
  readonly runOutdated = computed(() => {
    const code = this.lastRunCodeState();
    return code !== undefined && code !== this.attemptState()?.currentCode;
  });

  /**
   * Tests passed out of the total in the last run, while it still describes the code: the one of
   * this visit or, after a reload, the one recorded.
   */
  readonly testCount = computed(() => {
    const run = this.lastRunState();
    if (!run) return this.recordedRun();
    if (this.runOutdated()) return undefined;
    return {
      passed: run.results.filter((result) => result.passed).length,
      total: run.results.length,
    };
  });

  private readonly busy = computed(() => this.running() || this.submitting());
  readonly canRun = computed(() => this.editable() && !this.busy() && !this.codeTooLong());
  /** Only a passed attempt can be submitted (2.4). */
  readonly canSubmit = computed(
    () => this.status() === 'passed' && !this.editingElsewhere() && !this.busy(),
  );

  constructor() {
    // Neither leaving the screen nor signing out loses what the student typed in the last 800 ms:
    // signing out waits for the save, as without a session it would fail.
    const removeTask = inject(AuthStore).beforeSignOut(() => this.saveBeforeLeaving());
    inject(DestroyRef).onDestroy(() => {
      removeTask();
      this.autosave.flush();
    });
  }

  /**
   * Opens the student's latest attempt at the assignment, or creates it in `in_progress` (2.4); with
   * `number`, that earlier one, to review it (2.5c). Then lists the others for the selector.
   */
  async open(assignmentId: string, number?: number): Promise<Attempt> {
    this.autosave.flush(); // the previous exercise keeps its last changes
    const key = `${assignmentId}#${number ?? 'latest'}`;
    this.openingKey = key;
    this.assignmentId = assignmentId;
    this.attemptState.set(undefined);
    this.attemptListState.set([]);
    const attempt = await this.attempts.openOrCreate(assignmentId, number);
    if (this.openingKey === key) {
      this.take(attempt);
      void this.loadList(assignmentId, key);
    }
    return attempt;
  }

  /** The selector is a help, not the exercise: without the list, it just does not show. */
  private async loadList(assignmentId: string, key: string): Promise<void> {
    try {
      const list = await this.attempts.list(assignmentId);
      if (this.openingKey === key) this.attemptListState.set(list);
    } catch {
      // Only the attempt open shows; opening the exercise again lists them
    }
  }

  /**
   * «Practicar de nuevo» (2.5c): the next attempt, with the editor empty and a new conversation. True
   * once it is open here; a failure stays in `actionError`.
   */
  async retry(): Promise<boolean> {
    const attempt = this.attemptState();
    const assignmentId = this.assignmentId;
    if (!attempt || !this.canRetry()) return false;
    this.actionErrorState.set(undefined);
    this.retryingState.set(true);
    try {
      const next = await this.attempts.retry(assignmentId);
      if (this.attemptState()?.id !== attempt.id) return false;
      this.take(next);
      this.attemptListState.update((list) =>
        [...list.filter((other) => other.id !== next.id), next].sort((a, b) => a.number - b.number),
      );
      return true;
    } catch (error) {
      if (this.attemptState()?.id === attempt.id) {
        this.actionErrorState.set({ action: 'retry', error });
      }
      return false;
    } finally {
      this.retryingState.set(false);
    }
  }

  /**
   * «Seguir aquí», after another tab took the attempt: reads it again, as that tab may have saved
   * newer code, and takes it back. On failure it stays read only, and the student can try again.
   */
  async continueHere(): Promise<void> {
    const current = this.attemptState();
    if (!current) return;
    try {
      const attempt = await this.attempts.openOrCreate(this.assignmentId, current.number);
      if (this.attemptState()?.id === attempt.id) this.take(attempt);
    } catch {
      // Still taken elsewhere here: the notice and its button stay
    }
  }

  /** Shows the attempt the server returned, with the local draft if newer, and claims this tab. */
  private take(attempt: Attempt): void {
    const draft = this.restorableDraft(attempt);
    this.attemptState.set(
      draft === undefined ? attempt : { ...attempt, currentCode: draft, status: 'in_progress' },
    );
    this.savedCodeState.set(attempt.currentCode);
    this.saveFailedState.set(false);
    this.changedState.set(draft !== undefined);
    this.draftRestoredState.set(draft !== undefined);
    this.lastRunState.set(undefined);
    this.lastRunCodeState.set(undefined);
    this.runReactionState.set(null);
    this.actionErrorState.set(undefined);
    this.openedAtState.set(Date.now());
    this.lastEditAtState.set(0);
    // What the server missed goes to it as soon as possible
    if (draft !== undefined) this.autosave.schedule(() => void this.startSave());
    // If another tab takes it, what this one still had goes to the server at once
    this.tabs.claim(attempt.id, () => this.autosave.flush());
  }

  /** Keeps the code the student types and saves it once they stop typing. */
  updateCode(code: string): void {
    const attempt = this.attemptState();
    if (!attempt || !this.editable() || code === attempt.currentCode) return;
    // Editing invalidates the last run, as the server will do on saving (2.4).
    this.attemptState.set({ ...attempt, currentCode: code, status: 'in_progress' });
    saveDraft(attempt.id, { code, base: this.savedCodeState() });
    this.saveFailedState.set(false);
    this.changedState.set(true);
    this.draftRestoredState.set(false);
    this.lastEditAtState.set(Date.now());
    this.autosave.schedule(() => void this.startSave());
  }

  /** Saves without waiting, for instance when the tab is hidden. */
  saveNow(): void {
    this.autosave.flush();
  }

  /** Tries again after a save failed. */
  retrySave(): Promise<void> {
    this.autosave.cancel();
    return this.startSave();
  }

  /**
   * Runs every test with the current code, which the runner also saves, as the server does (2.3):
   * the pending autosave is dropped. Never throws: a failure stays in `actionError`.
   */
  async run(): Promise<void> {
    const attempt = this.attemptState();
    if (!attempt || !this.canRun()) return;
    this.autosave.cancel();
    this.actionErrorState.set(undefined);
    this.runningIdState.set(attempt.id);
    try {
      // A save on its way could land after the run and leave the code out of step with its status
      await this.saving;
      const before = this.attemptState();
      if (before?.id !== attempt.id) return;
      const code = before.currentCode;
      const result = await this.runner.run(attempt.id, code);
      const current = this.attemptState();
      if (current?.id !== attempt.id) return;
      const reaction = runReaction(this.lastRunState(), result);
      if (reaction) this.runReactionState.set({ id: crypto.randomUUID(), ...reaction });
      this.lastRunState.set(result);
      this.lastRunCodeState.set(code);
      this.savedCodeState.set(code);
      if (current.currentCode === code) clearDraft(attempt.id);
      // Code typed while it ran is newer than the run: the attempt stays in progress until saved
      this.attemptState.set({
        ...current,
        status: current.currentCode === code ? result.status : 'in_progress',
      });
    } catch (error) {
      if (this.attemptState()?.id !== attempt.id) return;
      this.actionErrorState.set({ action: 'run', error });
      // The autosave was dropped for the run: the code still has to reach the server
      if (this.hasUnsavedChanges()) this.autosave.schedule(() => void this.startSave());
    } finally {
      if (this.runningIdState() === attempt.id) this.runningIdState.set(undefined);
    }
  }

  /**
   * From `passed` to `submitted`, which freezes the code (2.4). True once submitted; a failure
   * stays in `actionError`.
   */
  async submit(): Promise<boolean> {
    const attempt = this.attemptState();
    if (!attempt || !this.canSubmit()) return false;
    this.actionErrorState.set(undefined);
    this.submittingIdState.set(attempt.id);
    try {
      const submitted = await this.attempts.submit(attempt.id);
      if (this.attemptState()?.id !== attempt.id) return false;
      this.attemptState.set(submitted);
      this.savedCodeState.set(submitted.currentCode);
      clearDraft(attempt.id);
      return true;
    } catch (error) {
      if (this.attemptState()?.id === attempt.id) {
        this.actionErrorState.set({ action: 'submit', error });
      }
      return false;
    } finally {
      if (this.submittingIdState() === attempt.id) this.submittingIdState.set(undefined);
    }
  }

  /** Sends the pending code now and waits for every save on its way. */
  private saveBeforeLeaving(): Promise<void> {
    this.autosave.flush();
    return this.saving;
  }

  /**
   * The code of the local draft, if it is newer than the server's: the attempt is open for changes
   * and the server has not changed it since the draft began (another device). Any other is dropped.
   */
  private restorableDraft(attempt: Attempt): string | undefined {
    const draft = readDraft(attempt.id);
    const usable =
      draft &&
      attempt.status !== 'submitted' &&
      draft.base === attempt.currentCode &&
      draft.code !== attempt.currentCode;
    if (usable) return draft.code;
    if (draft) clearDraft(attempt.id);
    return undefined;
  }

  private isCurrent(attemptId: string | undefined): boolean {
    return attemptId !== undefined && attemptId === this.attemptState()?.id;
  }

  /** One save at a time: another one asked for meanwhile goes once that one ends. */
  private startSave(): Promise<void> {
    if (this.savingIdState() !== undefined) {
      this.saveAgain = true;
    } else {
      this.saving = this.save();
    }
    return this.saving;
  }

  /** Never throws: a failure stays in `saveStatus`, and the code stays in the store. */
  private async save(): Promise<void> {
    const attempt = this.attemptState();
    if (
      !attempt ||
      attempt.currentCode === this.savedCodeState() ||
      isCodeTooLong(attempt.currentCode)
    ) {
      return;
    }
    const code = attempt.currentCode;
    this.savingIdState.set(attempt.id);
    try {
      const saved = await this.attempts.saveCode(attempt.id, code);
      // Only the attempt still open takes the answer, keeping what was typed meanwhile.
      const current = this.attemptState();
      if (current?.id === saved.id) {
        this.savedCodeState.set(code);
        this.saveFailedState.set(false);
        this.attemptState.set({
          ...saved,
          currentCode: current.currentCode,
          status: current.status,
        });
        // The draft now starts from what the server has, or is no longer needed
        if (current.currentCode === code) {
          clearDraft(saved.id);
        } else {
          saveDraft(saved.id, { code: current.currentCode, base: code });
        }
      }
    } catch {
      // Another exercise open meanwhile: its local draft keeps the code until it is opened again
      if (this.attemptState()?.id === attempt.id) this.saveFailedState.set(true);
    } finally {
      this.savingIdState.set(undefined);
    }
    if (this.saveAgain) {
      this.saveAgain = false;
      await this.save();
    }
  }
}
