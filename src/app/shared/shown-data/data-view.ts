import { formatDate, formatPercent } from '@angular/common';

import type { AttemptStatus } from '../../data/attempt';
import { DIFFICULTIES, type Difficulty } from '../../data/exercise';
import type { ToolRequest } from '../../data/tutor';
import {
  DATA_VIEWS,
  type DataViewKind,
  type ProgressCounts,
  SHOWN_QUERIES,
  type ShownQuery,
} from '../../data/tutor/tutor-tools';
import type { ChartBar } from '../bar-chart/bar-chart';
import { difficultyLabel } from '../difficulty-chip/difficulty-chip';
import { statusLabel } from '../status-chip/status-chip';

/*
 * What the tutor shows under an answer (7.4k4b, D-149): the data of one of its queries, drawn by the
 * app as a card, a chart or a table, never figures written by the model. The model chooses the query
 * and the form; this file turns the data into what each piece draws, and into text for «Copiar la
 * conversación». Data of an unexpected shape draw nothing.
 */

/** A line of the card of the progress: the whole or a subject. */
export interface ProgressLine extends ProgressCounts {
  /** The subject; none for the whole. */
  readonly name: string | null;
  /** Passed of assigned, from 0 to 100. */
  readonly percent: number;
}

/** A slice of a pie or a ring: a part of the whole. */
export interface Slice {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  /** Its share, as «25 %» in the language of the interface. */
  readonly percent: string;
  /** Where it starts and how long it is, out of 100, along the circle. */
  readonly offset: number;
  readonly length: number;
  /** Its colour, as a stroke of the circle and as a swatch of the legend. */
  readonly stroke: string;
  readonly swatch: string;
}

export interface TableColumn {
  readonly label: string;
  /** Figures align to the end, so they read down the column. */
  readonly numeric: boolean;
  /** The subject: left out when every row has the same one, as it only takes room. */
  readonly grouping?: true;
}

export type DataView =
  | {
      readonly kind: 'progress';
      readonly title: string;
      readonly total: ProgressLine;
      readonly subjects: readonly ProgressLine[];
    }
  | { readonly kind: 'bar'; readonly title: string; readonly bars: readonly ChartBar[] }
  | {
      readonly kind: 'pie' | 'donut';
      readonly title: string;
      readonly slices: readonly Slice[];
    }
  | {
      readonly kind: 'table';
      readonly title: string;
      readonly columns: readonly TableColumn[];
      readonly rows: readonly (readonly string[])[];
    };

/** What a query gives to draw: its title, its table, and its bars or its parts if it has them. */
interface Dataset {
  readonly title: string;
  readonly columns: readonly TableColumn[];
  readonly rows: readonly (readonly string[])[];
  readonly bars?: readonly ChartBar[];
  readonly parts?: readonly Part[];
  /** Only the progress has its card. */
  readonly progress?: { readonly total: ProgressLine; readonly subjects: readonly ProgressLine[] };
}

/** A part of the whole before it is a slice. */
interface Part {
  readonly id: string;
  readonly label: string;
  readonly value: number;
  readonly tone: Tone;
}

/**
 * The colours of the parts, as tokens: those of the statuses of the catalog, and what is ready to
 * submit in its own, apart from what is submitted.
 */
const TONES = {
  submitted: { stroke: 'stroke-success', swatch: 'bg-success' },
  ready: { stroke: 'stroke-tertiary', swatch: 'bg-tertiary' },
  inProgress: { stroke: 'stroke-info', swatch: 'bg-info' },
  failing: { stroke: 'stroke-warning', swatch: 'bg-warning' },
  notStarted: { stroke: 'stroke-outline', swatch: 'bg-outline' },
} as const;

type Tone = keyof typeof TONES;

/** The bars draw in the main colour: they compare items, they are not statuses. */
const BAR_TONE = 'bg-primary';

/** More bars than this would not fit the panel of the tutor: the first ones, the hardest. */
export const MAX_BARS = 8;

/** More rows would make a table nobody reads in a chat: the first ones. */
export const MAX_ROWS = 20;

/** An empty cell: nothing to say there. */
const NONE = '—';

/** The statuses of an attempt, to tell one in the data. */
const STATUSES: readonly AttemptStatus[] = [
  'not_started',
  'in_progress',
  'tests_failed',
  'passed',
  'submitted',
];

/**
 * What a `showData` of the tutor draws: the form asked for if it fits the data, or the one that does
 * (a pie of what has no parts is a bar chart; a chart of what has no figures, a table). Null if the
 * call is not a `showData` or its data are not what its query gives.
 */
export function dataView(call: ToolRequest, locale: string): DataView | null {
  const query = call.arguments['query'];
  const as = call.arguments['as'];
  if (!isOneOf(SHOWN_QUERIES, query) || !isOneOf(DATA_VIEWS, as) || !isRecord(call.data)) {
    return null;
  }
  const data = datasetOf(query, call.data, locale);
  return data ? viewOf(data, as, locale) : null;
}

function viewOf(data: Dataset, as: DataViewKind, locale: string): DataView {
  const { title } = data;
  const parts = data.parts?.filter((part) => part.value > 0) ?? [];
  if (as === 'progress' && data.progress) return { kind: 'progress', title, ...data.progress };
  if ((as === 'pie' || as === 'donut') && parts.length > 0) {
    return { kind: as, title, slices: slicesOf(parts, locale) };
  }
  // Bars all at zero draw nothing: the table at least says what was counted
  if (as !== 'table' && data.bars?.some((each) => each.height > 0)) {
    return { kind: 'bar', title, bars: data.bars };
  }
  if (as !== 'table' && parts.length > 0) return { kind: 'bar', title, bars: partBars(parts) };
  return { kind: 'table', title, ...withoutRepeats(data.columns, data.rows.slice(0, MAX_ROWS)) };
}

/**
 * The columns that say something: the subject, when every row is of the same one, only takes room
 * in the narrow panel. Any other column stays, also with one value (every date overdue says much).
 */
function withoutRepeats(
  columns: readonly TableColumn[],
  rows: readonly (readonly string[])[],
): { columns: TableColumn[]; rows: string[][] } {
  const kept = columns
    .map((_, index) => index)
    .filter(
      (index) =>
        !columns[index].grouping ||
        rows.length < 2 ||
        rows.some((row) => row[index] !== rows[0][index]),
    );
  return {
    columns: kept.map((index) => columns[index]),
    rows: rows.map((row) => kept.map((index) => row[index])),
  };
}

function slicesOf(parts: readonly Part[], locale: string): Slice[] {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  let offset = 0;
  return parts.map((part) => {
    const length = (part.value / total) * 100;
    const slice = {
      id: part.id,
      label: part.label,
      value: part.value,
      percent: formatPercent(part.value / total, locale, '1.0-0'),
      offset,
      length,
      ...TONES[part.tone],
    };
    offset += length;
    return slice;
  });
}

function partBars(parts: readonly Part[]): ChartBar[] {
  const highest = Math.max(...parts.map((part) => part.value));
  return parts.map((part) => bar(part.id, part.label, part.value, (part.value / highest) * 100));
}

function bar(
  id: string,
  title: string,
  value: number | string,
  height: number,
  note: string | null = null,
): ChartBar {
  return {
    id,
    title,
    lang: null,
    value: String(value),
    height,
    tone: BAR_TONE,
    label: String(value),
    note,
  };
}

/** Bars as tall as their share of the highest; all of them flat when every value is 0. */
function barsOf<T>(
  items: readonly T[],
  value: (item: T) => number,
  each: (item: T, index: number, height: number) => ChartBar,
): ChartBar[] {
  const highest = Math.max(1, ...items.map(value));
  return items
    .slice(0, MAX_BARS)
    .map((item, index) => each(item, index, (value(item) / highest) * 100));
}

function datasetOf(query: ShownQuery, data: Record<string, unknown>, locale: string) {
  switch (query) {
    case 'getMyProgress':
      return progressData(data);
    case 'getDeadlines':
      return deadlinesData(data);
    case 'getMyDifficulties':
      return difficultiesData(data);
    case 'getMyActivity':
      return activityData(data, locale);
    case 'getBlocks':
      return blocksData(data, locale);
    case 'getExerciseStats':
      return statsData(data);
    case 'searchExercises':
      return exercisesData(data);
    case 'getTeacherView':
      return teacherData(data);
  }
}

function progressData(data: Record<string, unknown>): Dataset | null {
  const { total, subjects } = data;
  if (!isCounts(total) || !Array.isArray(subjects)) return null;
  const lines = subjects.filter(
    (each): each is ProgressCounts & { subject: string } =>
      isCounts(each) && typeof (each as { subject?: unknown }).subject === 'string',
  );
  const subjectLines = lines.map((each) => progressLine(each, each.subject));
  return {
    title: $localize`:@@tutorData.progress:Tu progreso`,
    progress: { total: progressLine(total, null), subjects: subjectLines },
    parts: [
      {
        id: 'submitted',
        label: $localize`:@@tutorData.submitted:Entregados`,
        value: total.submitted,
        tone: 'submitted',
      },
      {
        id: 'ready',
        label: $localize`:@@tutorData.ready:Listos para entregar`,
        value: total.readyToSubmit,
        tone: 'ready',
      },
      {
        id: 'inProgress',
        label: $localize`:@@tutorData.inProgress:A medias`,
        value: total.inProgress,
        tone: 'inProgress',
      },
      {
        id: 'failing',
        label: $localize`:@@tutorData.failing:Con fallos`,
        value: total.failing,
        tone: 'failing',
      },
      {
        id: 'notStarted',
        label: $localize`:@@tutorData.notStarted:Sin empezar`,
        value: total.notStarted,
        tone: 'notStarted',
      },
    ],
    bars: subjectLines.map((line, index) =>
      bar(
        `subject-${index}`,
        line.name as string,
        `${line.passed}/${line.assigned}`,
        line.percent,
        line.readyToSubmit > 0 ? readyNote(line.readyToSubmit) : null,
      ),
    ),
    columns: [
      text($localize`:@@tutorData.subject:Asignatura`),
      figure($localize`:@@tutorData.passed:Superados`),
      figure($localize`:@@tutorData.ready:Listos para entregar`),
      figure($localize`:@@tutorData.submitted:Entregados`),
      figure($localize`:@@tutorData.toPass:Por superar`),
    ],
    rows: [...subjectLines, progressLine(total, $localize`:@@tutorData.total:Total`)].map(
      (line) => [
        line.name as string,
        `${line.passed}/${line.assigned}`,
        String(line.readyToSubmit),
        String(line.submitted),
        String(line.toPass),
      ],
    ),
  };
}

function progressLine(counts: ProgressCounts, name: string | null): ProgressLine {
  const { assigned, passed, submitted, readyToSubmit, toPass, inProgress, failing, notStarted } =
    counts;
  return {
    name,
    assigned,
    passed,
    submitted,
    readyToSubmit,
    toPass,
    inProgress,
    failing,
    notStarted,
    percent: assigned > 0 ? (passed / assigned) * 100 : 0,
  };
}

function readyNote(count: number): string {
  return $localize`:@@tutorData.readyNote:Listos: ${count}:count:`;
}

function deadlinesData(data: Record<string, unknown>): Dataset | null {
  const deadlines = recordsOf(data['deadlines']);
  if (!deadlines) return null;
  return {
    title: $localize`:@@tutorData.deadlines:Tus fechas de entrega`,
    columns: [
      text($localize`:@@tutorData.exercise:Ejercicio`),
      text($localize`:@@tutorData.left:Plazo`),
      text($localize`:@@tutorData.due:Entrega`),
      grouping($localize`:@@tutorData.subject:Asignatura`),
    ],
    rows: deadlines.map((each) => [
      textOf(each['title']),
      daysLeft(each['daysLeft']),
      textOf(each['due']),
      textOf(each['subject']),
    ]),
  };
}

function daysLeft(days: unknown): string {
  if (typeof days !== 'number') return NONE;
  if (days < 0) return $localize`:@@tutorData.overdue:Vencida`;
  if (days === 0) return $localize`:@@tutorData.today:Hoy`;
  if (days === 1) return $localize`:@@tutorData.tomorrow:Mañana`;
  return $localize`:@@tutorData.inDays:En ${days}:days: días`;
}

function difficultiesData(data: Record<string, unknown>): Dataset | null {
  const topics = recordsOf(data['byTopic']);
  if (!topics) return null;
  // The hints asked for say best where it is hard; without any, the runs of the tests
  const measure = topics.some((each) => numberOf(each['hints']) > 0) ? 'hints' : 'runs';
  return {
    title:
      measure === 'hints'
        ? $localize`:@@tutorData.difficulties:Pistas que has pedido por tema`
        : $localize`:@@tutorData.difficultiesRuns:Veces que has ejecutado las pruebas, por tema`,
    bars: barsOf(
      topics,
      (each) => numberOf(each[measure]),
      (each, index, height) =>
        bar(
          `topic-${index}`,
          textOf(each['topic']),
          numberOf(each[measure]),
          height,
          numberOf(each['failing']) > 0
            ? $localize`:@@tutorData.failingNote:Con fallos: ${numberOf(each['failing'])}:count:`
            : null,
        ),
    ),
    columns: [
      text($localize`:@@tutorData.topic:Tema`),
      figure($localize`:@@tutorData.exercises:Ejercicios`),
      figure($localize`:@@tutorData.passed:Superados`),
      figure($localize`:@@tutorData.failing:Con fallos`),
      figure($localize`:@@tutorData.runs:Ejecuciones`),
      figure($localize`:@@tutorData.hints:Pistas`),
      figure($localize`:@@tutorData.stuck:Atascos`),
    ],
    rows: topics.map((each) => [
      textOf(each['topic']),
      ...['exercises', 'passed', 'failing', 'runs', 'hints', 'stuck'].map((key) =>
        figureOf(each[key]),
      ),
    ]),
  };
}

function activityData(data: Record<string, unknown>, locale: string): Dataset | null {
  const weeks = recordsOf(data['weeks']);
  if (!weeks) return null;
  const week = (each: Record<string, unknown>) =>
    `${dayOf(each['from'], locale)} – ${dayOf(each['to'], locale)}`;
  return {
    title: $localize`:@@tutorData.activity:Ejercicios que has trabajado cada semana`,
    bars: barsOf(
      weeks,
      (each) => numberOf(each['workedOn']),
      (each, index, height) =>
        bar(
          `week-${index}`,
          week(each),
          numberOf(each['workedOn']),
          height,
          numberOf(each['submitted']) > 0
            ? $localize`:@@tutorData.submittedNote:Entregados: ${numberOf(each['submitted'])}:count:`
            : null,
        ),
    ),
    columns: [
      text($localize`:@@tutorData.week:Semana`),
      figure($localize`:@@tutorData.started:Empezados`),
      figure($localize`:@@tutorData.workedOn:Trabajados`),
      figure($localize`:@@tutorData.submitted:Entregados`),
    ],
    rows: weeks.map((each) => [
      week(each),
      ...['started', 'workedOn', 'submitted'].map((key) => figureOf(each[key])),
    ]),
  };
}

function blocksData(data: Record<string, unknown>, locale: string): Dataset | null {
  const subjects = recordsOf(data['subjects']);
  if (!subjects) return null;
  const blocks = subjects.flatMap((subject) =>
    (recordsOf(subject['blocks']) ?? []).map((block): Record<string, unknown> => ({
      ...block,
      subject: subject['subject'],
    })),
  );
  const several = subjects.length > 1;
  const share = (each: Record<string, unknown>) =>
    `${numberOf(each['passed'])}/${numberOf(each['exercises'])}`;
  return {
    title: $localize`:@@tutorData.blocks:Ejercicios superados de cada bloque`,
    bars: barsOf(
      blocks,
      (each) => numberOf(each['passed']) / Math.max(1, numberOf(each['exercises'])),
      (each, index, height) =>
        bar(
          `block-${index}`,
          textOf(each['title']),
          share(each),
          height,
          several ? textOf(each['subject']) : null,
        ),
    ),
    columns: [
      text($localize`:@@tutorData.block:Bloque`),
      grouping($localize`:@@tutorData.subject:Asignatura`),
      figure($localize`:@@tutorData.passed:Superados`),
      text($localize`:@@tutorData.nextDue:Próxima entrega`),
    ],
    rows: blocks.map((each) => [
      textOf(each['title']),
      textOf(each['subject']),
      share(each),
      typeof each['nextDueAt'] === 'string' ? formatDate(each['nextDueAt'], 'd MMM', locale) : NONE,
    ]),
  };
}

function statsData(data: Record<string, unknown>): Dataset | null {
  if (typeof data['exercise'] !== 'string') return null;
  const runs = numberOf(data['runs']);
  const failed = numberOf(data['failedRuns']);
  return {
    title: $localize`:@@tutorData.stats:Cómo vas en «${data['exercise']}:exercise:»`,
    parts: [
      {
        id: 'passedRuns',
        label: $localize`:@@tutorData.passedRuns:Ejecuciones sin fallos`,
        value: runs - failed,
        tone: 'submitted',
      },
      {
        id: 'failedRuns',
        label: $localize`:@@tutorData.failedRuns:Ejecuciones con fallos`,
        value: failed,
        tone: 'failing',
      },
    ],
    columns: [text($localize`:@@tutorData.what:Dato`), figure($localize`:@@tutorData.value:Valor`)],
    rows: [
      [$localize`:@@tutorData.status:Estado`, statusOf(data['status'])],
      [
        $localize`:@@tutorData.attempts:Intentos`,
        String(Array.isArray(data['attempts']) ? data['attempts'].length : 0),
      ],
      [$localize`:@@tutorData.runs:Ejecuciones`, String(runs)],
      [$localize`:@@tutorData.failedRuns:Ejecuciones con fallos`, String(failed)],
      [$localize`:@@tutorData.hints:Pistas`, figureOf(data['hints'])],
      [$localize`:@@tutorData.hintLevel:Nivel de pista`, figureOf(data['hintLevel'])],
    ],
  };
}

function exercisesData(data: Record<string, unknown>): Dataset | null {
  const exercises = recordsOf(data['exercises']);
  if (!exercises) return null;
  return {
    title: $localize`:@@tutorData.exercisesFound:Ejercicios que encajan`,
    columns: [
      text($localize`:@@tutorData.exercise:Ejercicio`),
      text($localize`:@@tutorData.block:Bloque`),
      text($localize`:@@tutorData.status:Estado`),
      text($localize`:@@tutorData.difficulty:Dificultad`),
    ],
    rows: exercises.map((each) => [
      textOf(each['title']),
      textOf(each['block']),
      statusOf(each['status']),
      isOneOf(DIFFICULTIES, each['difficulty'])
        ? difficultyLabel(each['difficulty'] as Difficulty)
        : NONE,
    ]),
  };
}

function teacherData(data: Record<string, unknown>): Dataset | null {
  const groups = recordsOf(data['groups']);
  if (!groups) return null;
  const exercises = groups.flatMap((group) => recordsOf(group['exercises']) ?? []);
  return {
    title: $localize`:@@tutorData.teacherView:Lo que ve tu docente de cada ejercicio`,
    columns: [
      text($localize`:@@tutorData.exercise:Ejercicio`),
      text($localize`:@@tutorData.status:Estado`),
      figure($localize`:@@tutorData.runs:Ejecuciones`),
      figure($localize`:@@tutorData.hints:Pistas`),
      figure($localize`:@@tutorData.pasted:Caracteres pegados`),
      figure($localize`:@@tutorData.leftWindow:Salidas de la ventana`),
      figure($localize`:@@tutorData.minutesAway:Minutos fuera`),
    ],
    rows: exercises.map((each) => [
      textOf(each['title']),
      statusOf(each['status']),
      ...['runs', 'hints', 'pastedChars', 'timesLeftTheWindow', 'minutesAway'].map((key) =>
        figureOf(each[key]),
      ),
    ]),
  };
}

/**
 * The view as text, for «Copiar la conversación» and wherever it cannot be drawn: its title, then a
 * line for each figure. «Label: value», which needs no plural in any language.
 */
export function dataViewText(view: DataView): string[] {
  switch (view.kind) {
    case 'progress':
      return [
        view.title,
        ...[view.total, ...view.subjects].map((line) => `- ${progressText(line)}`),
      ];
    case 'bar':
      return [
        view.title,
        ...view.bars.map(
          (each) => `- ${each.title}: ${each.value}${each.note ? ` (${each.note})` : ''}`,
        ),
      ];
    case 'pie':
    case 'donut':
      return [
        view.title,
        ...view.slices.map((each) => `- ${each.label}: ${each.value} (${each.percent})`),
      ];
    case 'table':
      return [
        view.title,
        view.columns.map((column) => column.label).join(' | '),
        ...view.rows.map((row) => row.join(' | ')),
      ];
  }
}

function progressText(line: ProgressLine): string {
  const name = line.name ?? $localize`:@@tutorData.total:Total`;
  return $localize`:@@tutorData.progressLine:${name}:name:: ${line.passed}:passed: de ${line.assigned}:assigned: superados; listos para entregar: ${line.readyToSubmit}:ready:; entregados: ${line.submitted}:submitted:; por superar: ${line.toPass}:toPass:`;
}

function text(label: string): TableColumn {
  return { label, numeric: false };
}

function grouping(label: string): TableColumn {
  return { label, numeric: false, grouping: true };
}

function figure(label: string): TableColumn {
  return { label, numeric: true };
}

function isOneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCounts(value: unknown): value is ProgressCounts {
  return (
    isRecord(value) &&
    [
      'assigned',
      'passed',
      'submitted',
      'readyToSubmit',
      'toPass',
      'inProgress',
      'failing',
      'notStarted',
    ].every((key) => typeof value[key] === 'number')
  );
}

/** A list of objects, skipping what is not one; null if it is not a list. */
function recordsOf(value: unknown): Record<string, unknown>[] | null {
  return Array.isArray(value) ? value.filter(isRecord) : null;
}

function textOf(value: unknown): string {
  return typeof value === 'string' && value !== '' ? value : NONE;
}

function numberOf(value: unknown): number {
  return typeof value === 'number' ? value : 0;
}

function figureOf(value: unknown): string {
  return typeof value === 'number' ? String(value) : NONE;
}

function statusOf(value: unknown): string {
  return isOneOf<AttemptStatus>(STATUSES, value) ? statusLabel(value) : NONE;
}

function dayOf(value: unknown, locale: string): string {
  return typeof value === 'string' ? formatDate(value, 'd MMM', locale) : NONE;
}
