import type { AttemptStatus } from '../attempt';
import type { ContentLocale } from '../localized-text';
import type { ToolRequest, ToolResult } from '../tutor';
import { suggestFix } from '../tutor/code-fix';
import { type DataViewKind, type ProgressCounts, withShownData } from '../tutor/tutor-tools';
import { TUTOR_SCRIPTS } from './fixtures/tutor-script';

/**
 * What the scripted tutor does with its tools (2.5e): ask for data first, or answer with actions.
 * Null when the message is not about anything a tool does.
 */
export type ScriptedTools =
  | { readonly queries: readonly ToolRequest[] }
  | { readonly text: string; readonly actions: readonly ToolRequest[] };

/** The ways of asking that the scripted tutor understands, compared without accents. */
const PATTERNS = {
  quota: /preguntas (me )?quedan|questions (do i have )?left|preguntes (em )?queden/,
  teacher: /profesor|\bprofe\b|teacher|professor/,
  deadlines: /fecha|plazo|cuando .*entreg|deadline|\bdue\b|termini|quan .*lliur/,
  subjects: /que asignaturas|which subjects|quines assignatures/,
  stats: /errores|fallos|intentos|mistakes|errors|attempts|errades|intents/,
  difficulties: /me cuesta|dificultades|struggle|em costa|dificultats/,
  activity: /actividad|activity|activitat|he trabajado|have i worked|he treballat/,
  blocks: /\bbloques\b|\bblocks\b|\bblocs\b/,
  pie: /sectores|quesito|\bpie\b|sectors|formatget/,
  donut: /anillo|donut|\banell\b/,
  progress: /cuant|how many|quant|me queda|left to do|have left|em queda|progres/,
  next: /siguiente|next one|seguent/,
  open: /ponme|practic(ar|a|e)|practis|abre(me)?|otro ejercicio|another exercise|open (an?|another)|posa'?m|obre|un altre/,
  dark: /(modo|tema) oscuro|dark (mode|theme)|(mode|tema) fosc/,
  light: /(modo|tema) claro|light (mode|theme)|(mode|tema) clar/,
  palette: /\b(color|colour|paleta|palette|tema|theme)\b/,
  paletteName: /\b(verde|green|verd|azul|blue|blau|violeta|violet|teja|terracotta|teula)\b/,
  english: /en ingles|in english|en angles/,
  mark: /resalta|marca(me)? la|highlight|ressalta/,
  settings: /ajustes|settings|configuracio/,
  fix: /arregl|corrig|correg|despiste|\bfix\b|distraccio/,
  format: /formatea|ordena(me)? el codigo|indenta|\bformat|tidy|endreca/,
  run: /ejecuta|run the tests|run my code|executa/,
  submit: /entregal|entregar|entrega(me)? el|submit|lliura/,
};

/** The palette each colour word names, in the three languages (7.3). */
const PALETTE_WORDS: Record<string, string> = {
  verde: 'green',
  green: 'green',
  verd: 'green',
  azul: 'blue',
  blue: 'blue',
  blau: 'blue',
  violeta: 'violet',
  violet: 'violet',
  teja: 'terracotta',
  terracotta: 'terracotta',
  teula: 'terracotta',
};

/** The code and the attempt, for what only our tutor does in them (2.5f). */
export interface ScriptedCode {
  readonly code: string;
  readonly functionName: string;
  readonly status: AttemptStatus;
}

/** «de bucles», «about loops», «practicar bucles»: the topic of the exercise asked for. */
const TOPIC = /(?:(?:de|about|sobre)|practic(?:ar|a|e)|practis(?:e)?) ([a-z]+)\s*[?!.]*$/;

/** «la línea 3», «line 3», «la línia 3». */
const LINE = /(?:linea|line|linia) (\d+)/;

export function scriptedTools(
  message: string,
  results: readonly ToolResult[] | undefined,
  language: ContentLocale,
  { code, functionName, status }: ScriptedCode = {
    code: '',
    functionName: '',
    status: 'in_progress',
  },
): ScriptedTools | null {
  const say = TUTOR_SCRIPTS[language].tools;
  const text = message.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  // A pie or a ring when the student asks for one; otherwise, the form of each query (7.4k4b)
  const shape: DataViewKind | undefined = PATTERNS.donut.test(text)
    ? 'donut'
    : PATTERNS.pie.test(text)
      ? 'pie'
      : undefined;
  const query = (name: string, args: Record<string, unknown> = {}): ScriptedTools =>
    results
      ? drawn(answerWith(results, language, shape), results)
      : { queries: [{ name, arguments: args }] };

  if (PATTERNS.quota.test(text)) return query('getTutorQuota');
  if (PATTERNS.teacher.test(text)) return query('getMyAccount');
  if (PATTERNS.deadlines.test(text)) return query('getDeadlines');
  if (PATTERNS.subjects.test(text)) return query('getMyProgress');
  if (PATTERNS.difficulties.test(text)) return query('getMyDifficulties');
  if (PATTERNS.activity.test(text)) return query('getMyActivity');
  if (PATTERNS.blocks.test(text)) return query('getBlocks');
  if (PATTERNS.progress.test(text)) {
    return query(PATTERNS.stats.test(text) ? 'getExerciseStats' : 'getMyProgress');
  }
  // What only our tutor does in the code and with the submission, with a button (2.5f)
  if (PATTERNS.fix.test(text)) {
    const fix = suggestFix(code, { functionName });
    return fix
      ? { text: say.fix(fix.line), actions: [{ name: 'proposeFix', arguments: { ...fix } }] }
      : { text: say.noFix, actions: [] };
  }
  if (PATTERNS.format.test(text)) {
    return { text: say.format, actions: [{ name: 'formatCode', arguments: {} }] };
  }
  if (PATTERNS.submit.test(text)) {
    return status === 'passed'
      ? { text: say.submit, actions: [{ name: 'submitAttempt', arguments: {} }] }
      : { text: say.notPassed, actions: [{ name: 'runTests', arguments: {} }] };
  }
  if (PATTERNS.run.test(text)) {
    return { text: say.run, actions: [{ name: 'runTests', arguments: {} }] };
  }
  if (PATTERNS.next.test(text)) {
    return {
      text: say.openNext,
      actions: [{ name: 'openExercise', arguments: { exercise: 'next' } }],
    };
  }
  if (PATTERNS.open.test(text)) {
    const topic = TOPIC.exec(text)?.[1];
    return query('searchExercises', { ...(topic ? { text: topic } : {}), status: 'pending' });
  }
  const palette = PATTERNS.palette.test(text) && PATTERNS.paletteName.exec(text)?.[1];
  if (palette) {
    return {
      text: say.palette,
      actions: [{ name: 'updateSettings', arguments: { palette: PALETTE_WORDS[palette] } }],
    };
  }
  if (PATTERNS.dark.test(text) || PATTERNS.light.test(text)) {
    const theme = PATTERNS.dark.test(text) ? 'dark' : 'light';
    return { text: say.theme, actions: [{ name: 'updateSettings', arguments: { theme } }] };
  }
  if (PATTERNS.english.test(text)) {
    return {
      text: say.language,
      actions: [{ name: 'updateSettings', arguments: { language: 'en' } }],
    };
  }
  if (PATTERNS.mark.test(text)) {
    const line = Number(LINE.exec(text)?.[1] ?? 1);
    return {
      text: say.mark(line),
      actions: [{ name: 'highlightLines', arguments: { lines: [{ line, note: say.markNote }] } }],
    };
  }
  if (PATTERNS.settings.test(text)) {
    return { text: say.settings, actions: [{ name: 'navigate', arguments: { to: 'settings' } }] };
  }
  return null;
}

/** As the server: each `showData` with the data of its query, which the chat draws (7.4k4b). */
function drawn(answer: ScriptedAnswer, results: readonly ToolResult[]): ScriptedAnswer {
  return { ...answer, actions: withShownData(answer.actions, results) };
}

/** An answer, never a query: what it says and its actions. */
type ScriptedAnswer = Extract<ScriptedTools, { readonly text: string }>;

/** What the chat draws of a query, in the form asked for or its own. */
function show(query: string, as: DataViewKind): ToolRequest {
  return { name: 'showData', arguments: { query, as } };
}

interface DeadlineLine {
  readonly title: string;
  readonly daysLeft: number;
}

interface TeacherLine {
  readonly subject: string;
  readonly teacher: string | null;
}

/**
 * The answer once the data arrived: what it says, the button to open what it found, and what the
 * chat draws of the data, with the replies it suggests after the progress (7.4k4b).
 */
function answerWith(
  results: readonly ToolResult[],
  language: ContentLocale,
  shape: DataViewKind | undefined,
): ScriptedAnswer {
  const say = TUTOR_SCRIPTS[language].tools;
  const [{ name, result }] = results;
  if (typeof result !== 'object' || result === null || 'error' in result) {
    return { text: say.unavailable, actions: [] };
  }
  switch (name) {
    case 'getMyProgress': {
      const { subjects, total } = result as {
        readonly subjects: readonly { readonly subject: string }[];
        readonly total: ProgressCounts;
      };
      const names = subjects.map((each) => each.subject).join(', ');
      return {
        text: `${say.subjects(names)} ${say.progress(total)}`,
        actions: [
          show(name, shape ?? 'progress'),
          { name: 'suggestReplies', arguments: { replies: say.replies } },
        ],
      };
    }
    case 'getExerciseStats': {
      const { runs, failedRuns, hints } = result as {
        readonly runs: number;
        readonly failedRuns: number;
        readonly hints: number;
      };
      return { text: say.stats(runs, failedRuns, hints), actions: [show(name, shape ?? 'donut')] };
    }
    case 'getDeadlines': {
      const [first] = (result as { readonly deadlines: readonly DeadlineLine[] }).deadlines;
      return first
        ? {
            text: say.deadline(first.title, first.daysLeft),
            actions: [show(name, shape ?? 'table')],
          }
        : { text: say.noDeadlines, actions: [] };
    }
    case 'getMyDifficulties': {
      const [hardest] = (
        result as {
          readonly byTopic: readonly {
            readonly topic: string;
            readonly runs: number;
            readonly hints: number;
          }[];
        }
      ).byTopic;
      // The hardest first: with neither runs nor hints, there is nothing to say yet
      return hardest && hardest.runs + hardest.hints > 0
        ? { text: say.difficulties(hardest.topic), actions: [show(name, shape ?? 'bar')] }
        : { text: say.noDifficulties, actions: [] };
    }
    case 'getMyActivity': {
      const { weeks } = result as { readonly weeks: readonly { readonly workedOn: number }[] };
      return weeks.some((week) => week.workedOn > 0)
        ? { text: say.activity, actions: [show(name, shape ?? 'bar')] }
        : { text: say.noActivity, actions: [] };
    }
    case 'getBlocks':
      return { text: say.blocks, actions: [show(name, shape ?? 'bar')] };
    case 'getMyAccount': {
      const { groups } = result as { readonly groups: readonly TeacherLine[] };
      const names = groups.map((group) => `${group.teacher ?? '—'} (${group.subject})`).join(', ');
      return { text: say.teachers(names), actions: [] };
    }
    case 'getTutorQuota': {
      const { leftToday, perDay } = result as {
        readonly leftToday: number;
        readonly perDay: number;
      };
      return { text: say.quota(leftToday, perDay), actions: [] };
    }
    default: {
      const [found] = (result as { readonly exercises: readonly { id: string; title: string }[] })
        .exercises;
      return found
        ? {
            text: say.open(found.title),
            actions: [{ name: 'openExercise', arguments: { exercise: found.id } }],
          }
        : { text: say.noMatch, actions: [] };
    }
  }
}
