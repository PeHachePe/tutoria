import type { ContentLocale } from '../localized-text';
import type { ToolRequest, ToolResult } from '../tutor';
import { ASSIGN_EXERCISE, TEACHER_TOOL, type TeacherPage } from '../tutor/teacher-tools';
import { TEACHER_SCRIPTS } from './fixtures/teacher-script';
import type { ScriptedAnswer } from './scripted-answer';

/** What the scripted mascot of the teacher reads: the question and the data of its queries. */
export interface TeacherScriptInput {
  /** As it arrives, with the students as «Alumno 3» (D-174). */
  readonly message: string;
  readonly language: ContentLocale;
  readonly results?: readonly ToolResult[];
  /** The page of the area the teacher is on: assigning is only offered in Bloques. */
  readonly page?: TeacherPage;
}

/** The ways of asking it understands, compared without accents and in lowercase. */
const PATTERNS = {
  groups: /que grupos|which groups|quins grups|mis grupos|my groups|els meus grups/,
  stuck:
    /atascad|necesita ayuda|necesitan ayuda|stuck|need help|needs help|encallat|necessita ajuda/,
  assign: /\basigna|\bassign/,
  open: /\babre|\bopen|\bobre|llevame|take me|porta'?m/,
  progress: /como va|how is|how's|com va|bloques|blocks|blocs/,
};

/** «Alumno 3», as the model sees a student (D-174), in any of the three languages. */
const ALIAS = /\b(?:alumn[oae]|student) \d+/i;

/** The words of each page it opens. */
const PAGE_WORDS: readonly (readonly [TeacherPage, RegExp])[] = [
  ['live', /en vivo|\blive\b|en directe/],
  ['history', /historic|history/],
  ['blocks', /bloques|blocks|blocs/],
  ['exercises', /ejercicios|exercises|exercicis|banco|bank/],
  ['groups', /grupos|groups|grups/],
];

/** «asigna Suma al tema 1», «assign Sum to unit 1», «assigna Suma al tema 1». */
const ASSIGNMENT =
  /(?:asigna|assigna|assign)\s+(?:el ejercicio |the exercise |l'exercici )?(.+?)\s+(?:al|a|to)\s+(?:bloque |block |bloc )?(.+?)[?.!]*$/i;

/**
 * «¿Cómo va 1.º DAW A?», read without accents (the tools search without them): the group, unless it
 * is «mi grupo», which needs to know the groups first.
 */
const GROUP_ASKED =
  /(?:como va|com va|how is|how's)\s+(.+?)(?:\s+(?:en|in|por|by|per)\b.*)?[?.!]*$/;
const MY_GROUP = /^(?:mi|my|el meu|la meva)\b/;

/** How many of the queue it says before sending the teacher to the live panel. */
const STUCK_SHOWN = 3;

/**
 * The scripted mascot of the teacher (7.4o, D-174), as the model will answer in 7.4o2: it asks for
 * the data of the teacher's tools, answers with them and offers the buttons of the pages. It only
 * knows the students by their alias, as the model.
 */
export function scriptedTeacherAnswer({
  message,
  language,
  results,
  page,
}: TeacherScriptInput): ScriptedAnswer {
  const script = TEACHER_SCRIPTS[language];
  const asked = withoutAccents(message);
  if (results) return withData(script, results, asked, language);

  const assignment = ASSIGNMENT.exec(message.trim());
  if (PATTERNS.assign.test(asked) && page !== 'blocks') {
    return answer(script.assignElsewhere, [openPage('blocks')]);
  }
  if (PATTERNS.assign.test(asked) && assignment) {
    return answer(script.assign, [
      { name: ASSIGN_EXERCISE.name, arguments: { exercise: assignment[1], block: assignment[2] } },
    ]);
  }
  const student = ALIAS.exec(message)?.[0];
  if (student && PATTERNS.open.test(asked)) {
    return answer(script.open, [openPage('student', { student })]);
  }
  if (student) return query(TEACHER_TOOL.getStudentSummary.name, { student });
  const named = PAGE_WORDS.find(([, words]) => words.test(asked))?.[0];
  if (named && PATTERNS.open.test(asked)) return answer(script.open, [openPage(named)]);
  if (PATTERNS.stuck.test(asked)) return query(TEACHER_TOOL.getStuckStudents.name, {});
  if (PATTERNS.groups.test(asked)) return query(TEACHER_TOOL.getTeacherGroups.name, {});
  if (PATTERNS.progress.test(asked)) {
    const group = GROUP_ASKED.exec(asked.trim())?.[1];
    // «My group»: first which ones the teacher has, as the model would
    return group && !MY_GROUP.test(group)
      ? query(TEACHER_TOOL.getBlockProgress.name, { group })
      : query(TEACHER_TOOL.getTeacherGroups.name, {});
  }
  return answer(script.answer);
}

/** The answer with the data of its query, which the app sent back with the students as aliases. */
function withData(
  script: (typeof TEACHER_SCRIPTS)[ContentLocale],
  results: readonly ToolResult[],
  asked: string,
  language: ContentLocale,
): ScriptedAnswer {
  const [{ name, result }] = results;
  // Every query gives an object or a list; one that could not, why
  if ((result as { readonly error?: string }).error) return answer(script.notFound);
  switch (name) {
    case TEACHER_TOOL.getTeacherGroups.name: {
      const groups = (result as readonly { readonly name: string; readonly current: boolean }[])
        .filter((group) => group.current)
        .map((group) => group.name);
      if (groups.length === 0) return answer(script.noGroups);
      if (!PATTERNS.progress.test(asked) || PATTERNS.groups.test(asked)) {
        return answer(fill(script.groups, { groups: groups.join(', ') }));
      }
      // How «my group» is doing: the only one, or which of them
      return groups.length === 1
        ? query(TEACHER_TOOL.getBlockProgress.name, { group: groups[0] })
        : answer(fill(script.whichGroup, { groups: listOf(groups, language) }));
    }
    case TEACHER_TOOL.getStuckStudents.name:
      return stuckAnswer(script, result as readonly StuckGroupSeen[]);
    case TEACHER_TOOL.getBlockProgress.name: {
      const progress = result as GroupProgressSeen;
      const list = progress.blocks
        .map((block) =>
          fill(script.progressLine, {
            block: block.title,
            solved: String(block.solvedPercent),
            hints: String(block.hintsPerExercise),
          }),
        )
        .join('; ');
      return answer(fill(script.progress, { group: progress.group, list }));
    }
    default: {
      const summary = result as StudentSummarySeen;
      const list = summary.groups
        .map((group) =>
          fill(script.summaryLine, {
            group: group.group,
            solved: String(group.exercises.solved),
            total: String(group.exercises.total),
            failing: String(group.exercises.failing),
          }),
        )
        .join('; ');
      return answer(fill(script.summary, { student: summary.student, list }), [
        openPage('student', { student: summary.student }),
      ]);
    }
  }
}

/** Who needs the teacher, the first ones, with the button of the attempt of the first. */
function stuckAnswer(
  script: (typeof TEACHER_SCRIPTS)[ContentLocale],
  groups: readonly StuckGroupSeen[],
): ScriptedAnswer {
  const students = groups.flatMap((group) => group.students);
  if (students.length === 0) return answer(script.nobodyStuck);
  const list = students
    .slice(0, STUCK_SHOWN)
    .map((student) =>
      fill(script.stuckLine, {
        student: student.student,
        minutes: String(student.waitingMinutes),
        exercise: student.exercise,
        block: student.block,
        reason: script.reasons[student.reason.kind] ?? student.reason.kind,
      }),
    )
    .join('; ');
  const more = students.length - STUCK_SHOWN;
  const text =
    fill(script.stuck, { list }) + (more > 0 ? fill(script.stuckMore, { more: String(more) }) : '');
  return answer(text, [
    openPage('live', { attempt: students[0].attemptId }),
    openPage('student', { student: students[0].student }),
  ]);
}

/** What the script reads of the results: the fields its texts say, already with the aliases. */
interface StuckGroupSeen {
  readonly students: readonly {
    readonly student: string;
    readonly exercise: string;
    readonly block: string;
    readonly reason: { readonly kind: string };
    readonly waitingMinutes: number;
    readonly attemptId: string;
  }[];
}

interface GroupProgressSeen {
  readonly group: string;
  readonly blocks: readonly {
    readonly title: string;
    readonly solvedPercent: number;
    readonly hintsPerExercise: number;
  }[];
}

interface StudentSummarySeen {
  readonly student: string;
  readonly groups: readonly {
    readonly group: string;
    readonly exercises: {
      readonly total: number;
      readonly solved: number;
      readonly failing: number;
    };
  }[];
}

function openPage(to: TeacherPage, more: Readonly<Record<string, string>> = {}): ToolRequest {
  return { name: TEACHER_TOOL.openTeacherPage.name, arguments: { to, ...more } };
}

function query(name: string, args: Readonly<Record<string, unknown>>): ScriptedAnswer {
  return { ...answer(''), queries: [{ name, arguments: args }] };
}

function answer(text: string, actions?: readonly ToolRequest[]): ScriptedAnswer {
  return {
    text,
    hintLevel: 1,
    emotion: 'joy',
    intensity: 2,
    reaction: actions ? 'applause' : 'thinking',
    elusion: false,
    silent: false,
    ...(actions ? { actions } : {}),
  };
}

/** «1.º DAW A, 1.º DAM B o 2.º DAW A». */
function listOf(items: readonly string[], language: ContentLocale): string {
  return new Intl.ListFormat(language, { type: 'disjunction' }).format(items);
}

/** The text with each `{key}` of its values: every text of the script names only what it gets. */
function fill(text: string, values: Readonly<Record<string, string>>): string {
  return text.replace(/\{(\w+)\}/g, (_, key: string) => values[key]);
}

function withoutAccents(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}
