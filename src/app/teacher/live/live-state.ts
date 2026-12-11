import type { Attempt, AttemptHistory } from '../../data/attempt';
import type { LiveExercise, LiveSnapshot, LiveStudent, LiveUpdate } from '../../data/live-service';
import type { ProcessEvent } from '../../data/process-event';
import type { TutorInteraction } from '../../data/tutor';

/**
 * What a student has done in the group: their attempts, and the events and tutor interactions of
 * those attempts.
 */
export interface StudentActivity {
  readonly student: LiveStudent;
  readonly attempts: readonly Attempt[];
  readonly events: readonly ProcessEvent[];
  readonly interactions: readonly TutorInteraction[];
}

/** A group followed live: its exercises and, by student id, what each one has done. */
export interface LiveState {
  /** Every exercise of the group, by block and position, as the snapshot gives them. */
  readonly exercises: readonly LiveExercise[];
  /** In the order of the snapshot (by name). */
  readonly students: ReadonlyMap<string, StudentActivity>;
}

/** The state of a group from its snapshot. */
export function liveState(snapshot: LiveSnapshot): LiveState {
  const students = new Map(
    snapshot.students.map((student) => {
      const attempts = snapshot.attempts.filter((attempt) => attempt.userId === student.id);
      const attemptIds = new Set(attempts.map((attempt) => attempt.id));
      const events = snapshot.events.filter((event) => attemptIds.has(event.attemptId));
      const interactions = snapshot.interactions.filter((interaction) =>
        attemptIds.has(interaction.attemptId),
      );
      return [student.id, { student, attempts, events, interactions }];
    }),
  );
  return { exercises: snapshot.exercises, students };
}

/**
 * Position of an exercise in its block, from 1, or null if it is not in the group: counted, as
 * `exercise_assignment.position` may have gaps.
 */
export function exercisePosition(
  exercises: readonly LiveExercise[],
  assignmentId: string,
): number | null {
  const exercise = exercises.find((entry) => entry.assignmentId === assignmentId);
  if (!exercise) return null;
  const block = exercises.filter((entry) => entry.blockId === exercise.blockId);
  return block.indexOf(exercise) + 1;
}

/**
 * The state after a live change, without mutating the previous one: only the student it concerns
 * gets a new entry. Changes of other groups, unknown attempts and repeated events leave
 * the very same state, so nothing derived from it recomputes.
 */
export function applyLiveUpdate(state: LiveState, update: LiveUpdate): LiveState {
  switch (update.type) {
    case 'attempt':
      return applyAttempt(state, update.attempt);
    case 'event':
      return applyEvent(state, update.event);
    case 'interaction':
      return applyInteraction(state, update.interaction);
  }
}

function applyInteraction(state: LiveState, interaction: TutorInteraction): LiveState {
  const activity = [...state.students.values()].find(({ attempts }) =>
    attempts.some((attempt) => attempt.id === interaction.attemptId),
  );
  if (!activity) return state;
  const known = activity.interactions.find(({ id }) => id === interaction.id);
  if (!known) {
    return withStudent(state, {
      ...activity,
      interactions: [...activity.interactions, interaction],
    });
  }
  // The same answer again is nothing new; one changed is what the student said of it (7.4i4, D-152)
  if (JSON.stringify(known) === JSON.stringify(interaction)) return state;
  return withStudent(state, {
    ...activity,
    interactions: activity.interactions.map((row) =>
      row.id === interaction.id ? interaction : row,
    ),
  });
}

function applyAttempt(state: LiveState, attempt: Attempt): LiveState {
  const activity = activityOfAttempt(state, attempt);
  if (!activity) {
    return state;
  }
  const others = activity.attempts.filter((candidate) => candidate.id !== attempt.id);
  return withStudent(state, { ...activity, attempts: [...others, attempt] });
}

function applyEvent(state: LiveState, event: ProcessEvent): LiveState {
  const activity = [...state.students.values()].find(({ attempts }) =>
    attempts.some((attempt) => attempt.id === event.attemptId),
  );
  if (!activity || activity.events.some((known) => known.id === event.id)) {
    return state;
  }
  return withStudent(state, { ...activity, events: [...activity.events, event] });
}

/**
 * The attempts whose history the state lacks once it applies `updates` (4.1d), each once: those it
 * does not know with an event or a tutor interaction, as a student back at an attempt older than the
 * session who only talks to the tutor, which does not move `updated_at`; and those of the group
 * that enter with a change but started before `since`, the moment the snapshot was read, which
 * come without what happened in them before.
 */
export function missingHistories(
  state: LiveState,
  updates: readonly LiveUpdate[],
  since: number,
): string[] {
  const missing = new Set<string>();
  updates.reduce((current, update) => {
    const attemptId = missingHistory(current, update, since);
    if (attemptId) missing.add(attemptId);
    return applyLiveUpdate(current, update);
  }, state);
  return [...missing];
}

/**
 * The state with an attempt read whole (4.1d): its events and tutor interactions join those it has,
 * none twice, and the attempt stays as it is if a live change already brought a newer version. An
 * attempt of another group, or of a student who is not in it, leaves the very same state.
 */
export function withAttemptHistory(state: LiveState, history: AttemptHistory): LiveState {
  const { attempt } = history;
  const activity = activityOfAttempt(state, attempt);
  if (!activity) {
    return state;
  }
  const known = activity.attempts.find((candidate) => candidate.id === attempt.id);
  const attempts =
    known && Date.parse(known.updatedAt) >= Date.parse(attempt.updatedAt)
      ? activity.attempts
      : [...activity.attempts.filter((candidate) => candidate !== known), attempt];
  return withStudent(state, {
    ...activity,
    attempts,
    events: withNew(activity.events, history.events),
    interactions: withNew(activity.interactions, history.interactions),
  });
}

/** The attempt of a change whose history the state lacks, or null. */
function missingHistory(state: LiveState, update: LiveUpdate, since: number): string | null {
  switch (update.type) {
    case 'attempt': {
      const { attempt } = update;
      const entersOld =
        !knowsAttempt(state, attempt.id) &&
        activityOfAttempt(state, attempt) !== undefined &&
        Date.parse(attempt.startedAt) < since;
      return entersOld ? attempt.id : null;
    }
    case 'event':
      return unknownAttempt(state, update.event.attemptId);
    case 'interaction':
      return unknownAttempt(state, update.interaction.attemptId);
  }
}

function unknownAttempt(state: LiveState, attemptId: string): string | null {
  return knowsAttempt(state, attemptId) ? null : attemptId;
}

function knowsAttempt(state: LiveState, attemptId: string): boolean {
  return [...state.students.values()].some(({ attempts }) =>
    attempts.some((attempt) => attempt.id === attemptId),
  );
}

/** What its student has done, if the attempt is of a student and an exercise of the group. */
function activityOfAttempt(state: LiveState, attempt: Attempt): StudentActivity | undefined {
  const inGroup = state.exercises.some((entry) => entry.assignmentId === attempt.assignmentId);
  return inGroup ? state.students.get(attempt.userId) : undefined;
}

/** The rows it has and, after them, those of `more` it does not have yet. */
function withNew<T extends { readonly id: string }>(rows: readonly T[], more: readonly T[]): T[] {
  const known = new Set(rows.map(({ id }) => id));
  return [...rows, ...more.filter(({ id }) => !known.has(id))];
}

function withStudent(state: LiveState, activity: StudentActivity): LiveState {
  const students = new Map(state.students);
  students.set(activity.student.id, activity);
  return { ...state, students };
}
