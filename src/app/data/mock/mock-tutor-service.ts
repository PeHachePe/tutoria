import { inject, Service } from '@angular/core';

import { DataError } from '../data-error';
import type { ProcessEvent } from '../process-event';
import {
  GENERAL_CONVERSATION_SHOWN,
  type GeneralInteraction,
  type GeneralTutorRequest,
  type ProactiveReason,
  type TeacherTutorRequest,
  type TutorEvent,
  type TutorInteraction,
  type TutorPreviewRequest,
  type TutorRequest,
} from '../tutor';
import { TutorService } from '../tutor-service';
import {
  MAX_REPORT_COMMENT_LENGTH,
  MAX_REPORT_TURNS_BYTES,
  REPORT_TURNS,
  TUTOR_REPORTS_PER_DAY,
  type TutorReportDraft,
} from '../tutor-report';
import type { AssignedGroup } from '../exercise';
import {
  classOfGroup,
  examGroupsOf,
  findOwnAttempt,
  findRow,
  now,
  requireOpenAttempt,
} from './mock-access';
import { MockDb } from './mock-db';
import type { MockTables } from './mock-tables';
import { MockNetwork } from './mock-network';
import { TUTOR_TYPING_MS, typeOut } from '../tutor/typing';
import { type ScriptedAnswer, scriptedAnswer, scriptedGeneralAnswer } from './scripted-answer';
import { scriptedTeacherAnswer } from './scripted-teacher-answer';

/** Version of the prompt the interactions record (2.6); the scripted tutor follows v0. */
const PROMPT_VERSION = 'v0';
/** The model the scripted tutor says answered, as the server does (7.4k5). */
const MOCK_MODEL = 'scripted';

/** The window of the limit per day of the tutor. */
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The scripted tutor (4.3): it answers by level and kind with the texts of the fixtures, as `meta`,
 * the text in chunks with short pauses and `done`, like the Edge Function `tutor` will. It also does
 * what the server does: decides the level (2.6), records the interaction and the `hint_requested` or
 * `proactive_intervention` events (2.8), and sometimes keeps quiet when it steps in on its own.
 */
@Service({ autoProvided: false })
export class MockTutorService extends TutorService {
  private readonly db = inject(MockDb);
  private readonly network = inject(MockNetwork);
  private readonly typingMs = inject(TUTOR_TYPING_MS);

  ask(request: TutorRequest): AsyncIterable<TutorEvent> {
    return this.answer(() => this.record(request));
  }

  /** The same script for a teacher trying an exercise, keeping nothing (4.3e, D-061). */
  tryOut(request: TutorPreviewRequest): AsyncIterable<TutorEvent> {
    return this.answer(() => ({ answer: this.preview(request), interactionId: null }));
  }

  /**
   * The general conversation of the student signed in (7.4k, D-138): only theirs, oldest first, its
   * latest turns.
   */
  conversation(): Promise<readonly GeneralInteraction[]> {
    return this.network.request(() => {
      const userId = this.db.requireUser('student').id;
      return (this.db.tables().generalInteractions[userId] ?? []).slice(
        -GENERAL_CONVERSATION_SHOWN,
      );
    });
  }

  /** «Borrar la conversación»: all of it, as the server deletes it (7.4k2, D-140). */
  clearConversation(): Promise<void> {
    return this.network.request(() => {
      const userId = this.db.requireUser('student').id;
      this.db.update('generalInteractions', (conversations) =>
        Object.fromEntries(Object.entries(conversations).filter(([owner]) => owner !== userId)),
      );
    });
  }

  /**
   * The turns of the student in the last 24 hours: here, every interaction of theirs, in an attempt
   * or outside, as the server counts the turns (7.4k4).
   */
  requestTimes(): Promise<readonly string[]> {
    return this.network.request(() => {
      const userId = this.db.requireUser('student').id;
      const tables = this.db.tables();
      const attempts = new Set(
        tables.attempts.filter((attempt) => attempt.userId === userId).map(({ id }) => id),
      );
      const since = Date.parse(now()) - DAY_MS;
      return [
        ...tables.interactions.filter((turn) => attempts.has(turn.attemptId)),
        ...(tables.generalInteractions[userId] ?? []),
      ]
        .map((turn) => turn.createdAt)
        .filter((at) => Date.parse(at) > since)
        .sort();
    });
  }

  /** Kept as the server keeps it, with its checks (`report_tutor_problem`, 7.4k5). */
  report(report: TutorReportDraft): Promise<void> {
    return this.network.request(() => {
      const user = this.db.requireUser('student');
      const userId = user.id;
      const tables = this.db.tables();
      if (report.attemptId) findOwnAttempt(tables, user, report.attemptId);
      const since = Date.parse(now()) - DAY_MS;
      const today = tables.tutorReports.filter(
        (sent) => sent.userId === userId && Date.parse(sent.createdAt) > since,
      );
      if (today.length >= TUTOR_REPORTS_PER_DAY) {
        throw new DataError('rate_limited', 'Too many reports today');
      }
      if (report.turns.length === 0 || report.turns.length > REPORT_TURNS) {
        throw new DataError('invalid', 'A report carries between one and ten turns');
      }
      if (new Blob([JSON.stringify(report.turns)]).size > MAX_REPORT_TURNS_BYTES) {
        throw new DataError('invalid', 'The turns are too long');
      }
      const { comment: written, ...rest } = report;
      const comment = written?.trim();
      if (comment && comment.length > MAX_REPORT_COMMENT_LENGTH) {
        throw new DataError('invalid', 'The comment is too long');
      }
      this.db.update('tutorReports', (rows) => [
        ...rows,
        {
          ...rest,
          // As `nullif(btrim(comment), '')`
          ...(comment ? { comment } : {}),
          id: crypto.randomUUID(),
          userId,
          createdAt: now(),
          reviewedAt: null,
        },
      ]);
    });
  }

  /** As `my_exam_groups` (D-150): nothing for the staff. */
  examGroups(): Promise<readonly AssignedGroup[]> {
    return this.network.request(() => {
      const user = this.db.requireUser();
      const tables = this.db.tables();
      return examGroupsOf(tables, user.id).map((group) => {
        const { name, schoolYear } = classOfGroup(tables, group);
        return {
          id: group.id,
          name,
          label: group.label,
          subject: findRow(tables.subjects, group.subjectId),
          schoolYear,
        };
      });
    });
  }

  /** Any change of the groups, also from the teacher in another tab, as Realtime would. */
  watchExamGroups(onChange: () => void): () => void {
    return this.db.onChange((tables, previous) => {
      if (tables.groups !== previous.groups) onChange();
    });
  }

  /** A question outside any exercise, answered and kept as the server will (7.4k, D-139). */
  converse(request: GeneralTutorRequest): AsyncIterable<TutorEvent> {
    return this.answer(() => this.recordGeneral(request));
  }

  /**
   * A question of the teacher's mascot (7.4o, D-174), answered as the server will in 7.4o2: only for
   * an active teacher, never the administration, and nothing kept, as it lives in the tab.
   */
  converseAsTeacher({
    message,
    language,
    results,
    page,
  }: TeacherTutorRequest): AsyncIterable<TutorEvent> {
    return this.answer(() => {
      if (!message.trim()) throw new DataError('invalid', 'A question needs its message');
      this.db.requireUser('teacher');
      return {
        answer: scriptedTeacherAnswer({ message, language, results, page }),
        interactionId: null,
      };
    });
  }

  private async *answer(
    pick: () => { answer: ScriptedAnswer; interactionId: string | null },
  ): AsyncGenerator<TutorEvent> {
    const { answer, interactionId } = await this.network.request(pick);
    const { emotion, intensity, reaction, hintLevel, text, silent, elusion, queries, actions } =
      answer;
    // It needs data of the student first: the app sends them back with the same request (2.5e)
    if (queries) {
      yield { type: 'query', calls: queries };
      return;
    }
    yield {
      type: 'meta',
      emotion,
      intensity,
      hintLevel,
      reaction,
      elusion,
      ...(actions?.length ? { actions } : {}),
    };
    for await (const chunk of typeOut(text, this.typingMs)) {
      yield { type: 'delta', text: chunk };
    }
    yield {
      type: 'done',
      interactionId,
      silent,
      ...(silent ? {} : { answeredBy: { promptVersion: PROMPT_VERSION, model: MOCK_MODEL } }),
    };
  }

  /** Picks the answer and records it, as the server does before answering. */
  private record(request: TutorRequest): {
    answer: ScriptedAnswer;
    interactionId: string | null;
  } {
    const { attemptId, kind, message, channel, reason, code, language, results } = request;
    checkRequest(request);
    const tables = this.db.tables();
    const attempt = findOwnAttempt(tables, this.db.requireUser(), attemptId);
    if (attempt.status === 'submitted') {
      throw new DataError('invalid', 'A submitted attempt gets no more help');
    }
    requireOpenAttempt(tables, attempt);
    checkTutorOn(tables, attempt.userId);
    // In the order they were recorded, oldest first
    const previous = tables.interactions.filter(
      (interaction) => interaction.attemptId === attemptId,
    );
    const exercise = findRow(tables.exercises, attempt.exerciseId);
    // Every exercise has tests: the first says how many arguments its function takes
    const [firstTest] = tables.tests.filter((test) => test.exerciseId === exercise.id);
    const answer = scriptedAnswer({
      kind,
      message,
      reason,
      lastIntervention:
        previous.at(-1)?.trigger === 'proactive'
          ? lastInterventionReason(tables.events, attemptId)
          : undefined,
      code,
      status: attempt.status,
      previous,
      language,
      exerciseFunction: { name: exercise.functionName, parameters: firstTest.input.length },
      results,
    });
    // Nothing is kept until it answers with the data (2.5e)
    if (answer.queries) return { answer, interactionId: null };
    const timestamp = now();

    const event = this.eventOf(request, answer, timestamp);
    if (event) {
      this.db.update('events', (rows) => [...rows, event]);
    }
    if (answer.silent) {
      return { answer, interactionId: null };
    }
    const interaction: TutorInteraction = {
      id: crypto.randomUUID(),
      attemptId,
      trigger: kind,
      hintLevel: answer.hintLevel,
      // Only a question carries a message (2.6), and how it arrived (7.4i1)
      studentMessage: message ?? null,
      ...(channel ? { channel } : {}),
      transcript: answer.text,
      emotion: answer.emotion,
      intensity: answer.intensity,
      elusion: answer.elusion,
      ...(answer.actions?.length ? { actions: answer.actions } : {}),
      promptVersion: PROMPT_VERSION,
      model: MOCK_MODEL,
      createdAt: timestamp,
    };
    this.db.update('interactions', (rows) => [...rows, interaction]);
    return { answer, interactionId: interaction.id };
  }

  /**
   * Picks the answer of the general conversation and keeps it with its student; nothing kept when the
   * student chose not to, as the server (D-140): then the turns of the session come with it.
   */
  private recordGeneral({ message, channel, language, results, session }: GeneralTutorRequest): {
    answer: ScriptedAnswer;
    interactionId: string | null;
  } {
    if (!message.trim()) throw new DataError('invalid', 'A question needs its message');
    const userId = this.db.requireUser('student').id;
    checkTutorOn(this.db.tables(), userId);
    const kept = this.db.tables().generalInteractions[userId] ?? [];
    const answer = scriptedGeneralAnswer({ message, previous: session ?? kept, language, results });
    if (answer.queries || session) return { answer, interactionId: null };
    const interaction: GeneralInteraction = {
      id: crypto.randomUUID(),
      studentMessage: message,
      ...(channel ? { channel } : {}),
      transcript: answer.text,
      emotion: answer.emotion,
      intensity: answer.intensity,
      elusion: answer.elusion,
      ...(answer.actions?.length ? { actions: answer.actions } : {}),
      promptVersion: PROMPT_VERSION,
      model: MOCK_MODEL,
      createdAt: now(),
    };
    this.db.update('generalInteractions', (conversations) => ({
      ...conversations,
      [userId]: [...kept, interaction],
    }));
    return { answer, interactionId: interaction.id };
  }

  /** The answer to a try, from the exercise and the turns the app sends: only for the staff. */
  private preview(request: TutorPreviewRequest): ScriptedAnswer {
    const { kind, message, code, language, results, preview } = request;
    this.db.requireUser('teacher', 'admin');
    checkRequest(request);
    // The teacher's preview never steps in on its own (D-061)
    if (kind === 'proactive') throw new DataError('invalid', 'A try gets no interventions');
    const { exercise } = preview;
    return scriptedAnswer({
      kind,
      message,
      code,
      status: preview.status,
      previous: preview.previous,
      language,
      exerciseFunction: { name: exercise.functionName, parameters: exercise.tests[0].input.length },
      results,
    });
  }

  /** The process event the server records for a hint or a proactive intervention (2.8). */
  private eventOf(
    { attemptId, kind, reason }: TutorRequest,
    answer: ScriptedAnswer,
    timestamp: string,
  ): ProcessEvent | undefined {
    const base = { id: crypto.randomUUID(), attemptId, timestamp };
    switch (kind) {
      case 'hint':
        return { ...base, type: 'hint_requested', detail: { level: answer.hintLevel } };
      case 'proactive':
        return {
          ...base,
          type: 'proactive_intervention',
          // `checkRequest()` made sure an intervention brings its reason
          detail: { silent: answer.silent, reason: reason as ProactiveReason },
        };
      case 'question':
        return undefined;
    }
  }
}

/** What the server turns down before anything else (2.6, 2.7). */
function checkRequest({
  kind,
  message,
  channel,
  reason,
}: TutorRequest | TutorPreviewRequest): void {
  if (kind === 'question' && !message?.trim()) {
    throw new DataError('invalid', 'A question needs its message');
  }
  if (kind !== 'question' && channel !== undefined) {
    throw new DataError('invalid', 'Only a question has a channel');
  }
  if ((kind === 'proactive') !== (reason !== undefined)) {
    throw new DataError('invalid', 'An intervention needs its reason, and only one has it');
  }
}

/** Why the tutor last stepped in and spoke on an attempt, read from its events (2.8). */
function lastInterventionReason(
  events: readonly ProcessEvent[],
  attemptId: string,
): ProactiveReason | undefined {
  return events
    .flatMap((event) =>
      event.attemptId === attemptId &&
      event.type === 'proactive_intervention' &&
      !event.detail.silent
        ? [event.detail.reason]
        : [],
    )
    .at(-1);
}

/** As the server (D-150): an exam in a group of the student switches off every tutor of theirs. */
function checkTutorOn(tables: MockTables, userId: string): void {
  if (examGroupsOf(tables, userId).length > 0) {
    throw new DataError('tutor_off', 'The tutor is off for an exam');
  }
}
