/**
 * The tools of the tutor (2.5e, D-051), in the format of WebMCP: a name, what it does and a JSON
 * Schema of its arguments. One registry with two uses: our tutor asks for them in its answers, and
 * the open ones are registered with WebMCP for any agent of the browser. The app implements each
 * one (`execute`); the Edge Function `tutor` hands them to the model and drops any call that is not
 * here or has wrong arguments. The Edge Function imports this file as it is, so it must not import
 * anything (D-042).
 */

/** The subset of JSON Schema the tools use, which `checkToolArguments` understands. */
export type ToolSchema =
  | {
      readonly type: 'string';
      readonly description?: string;
      readonly enum?: readonly string[];
      readonly minLength?: number;
      readonly maxLength?: number;
    }
  | {
      readonly type: 'integer';
      readonly description?: string;
      readonly minimum?: number;
      readonly maximum?: number;
    }
  | { readonly type: 'boolean'; readonly description?: string }
  | {
      readonly type: 'array';
      readonly description?: string;
      readonly items: ToolSchema;
      readonly minItems?: number;
      readonly maxItems?: number;
    }
  | ObjectSchema;

export interface ObjectSchema {
  readonly type: 'object';
  readonly description?: string;
  readonly properties: Readonly<Record<string, ToolSchema>>;
  readonly required?: readonly string[];
  readonly additionalProperties?: false;
  readonly minProperties?: number;
}

/**
 * How our tutor uses a tool: a query gives it data and the model answers with it (the browser runs
 * it and sends the result back); a view changes only what the screen shows, so it runs at once; a
 * display is drawn in the chat under the answer, and runs nothing (7.4k4b); the rest change
 * something (another page, a setting), so the student confirms them with a button.
 */
export type ToolUse = 'query' | 'view' | 'display' | 'confirm';

export interface TutorToolDefinition {
  readonly name: string;
  /** For the model and for the agents of WebMCP, in English like the rest of the contract. */
  readonly description: string;
  readonly inputSchema: ObjectSchema;
  readonly use: ToolUse;
  /** Open to any agent of the browser: never what touches the code, runs or submits (D-047). */
  readonly webMcp: boolean;
  /** The server adds it from another field of the answer; the model never asks for it (2.5f). */
  readonly fromServer?: true;
}

/** The statuses of an exercise the student can ask about; `pending` is any not submitted yet. */
export const TOOL_STATUSES = [
  'pending',
  'not_started',
  'in_progress',
  'tests_failed',
  'passed',
  'submitted',
] as const;

/**
 * The assigned exercises counted as the catalog shows them (7.4k2, D-143), in groups that add up to
 * `assigned`: those submitted, those ready to submit and those still to pass, with what each of
 * these is. `passed` is the «X/Y superados» of the catalog: the ready ones and the submitted ones.
 */
export interface ProgressCounts {
  readonly assigned: number;
  readonly passed: number;
  readonly submitted: number;
  /** Passed and not submitted yet: only submitting is left. */
  readonly readyToSubmit: number;
  /** Not passed yet: in progress, with failing tests or not started. */
  readonly toPass: number;
  readonly inProgress: number;
  readonly failing: number;
  readonly notStarted: number;
}

/** DIFFICULTIES of data/exercise.ts: this file has no imports, as the Edge Function reads it. */
const DIFFICULTY_VALUES = ['initial', 'medium', 'advanced', 'extension'] as const;

/** A few words of a title, a topic or a subject: enough to find it, never a text to process. */
const SEARCH_TEXT = { type: 'string', minLength: 1, maxLength: 80 } as const;

/** A query that needs nothing more. */
const NO_PARAMETERS = { type: 'object', properties: {}, additionalProperties: false } as const;

/** The most lines the tutor marks at once: more would point at nothing. */
export const MAX_HIGHLIGHTS = 5;

/** A note next to a highlighted line: a few words, like «revisa esta condición». */
export const MAX_NOTE_LENGTH = 80;

const GET_MY_PROGRESS = {
  name: 'getMyProgress',
  description:
    "The student's subjects and groups, and their assigned exercises counted as the catalog shows them, per subject and in all: `passed` of `assigned` (the «X/Y superados» of each subject in the catalog), of them `readyToSubmit` (passed, only submitting is left) and `submitted`; and `toPass`, those not passed yet: `inProgress`, `failing` (with failing tests) and `notStarted`. Optionally only the subjects whose name contains `subject`.",
  use: 'query',
  webMcp: true,
  inputSchema: {
    type: 'object',
    properties: { subject: { ...SEARCH_TEXT, description: 'Words of the name of a subject.' } },
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

const SEARCH_EXERCISES = {
  name: 'searchExercises',
  description:
    "The student's assigned exercises that match: words of their title, topics, block or subject, a status (`pending` is any not submitted yet) and a difficulty. Each with its id, title, block, subject, status and difficulty. Not for counting: getMyProgress counts them all.",
  use: 'query',
  webMcp: true,
  inputSchema: {
    type: 'object',
    properties: {
      text: {
        ...SEARCH_TEXT,
        description: 'Words of the title, a topic, the block or the subject.',
      },
      status: { type: 'string', enum: TOOL_STATUSES },
      difficulty: { type: 'string', enum: DIFFICULTY_VALUES },
      limit: { type: 'integer', minimum: 1, maximum: 10, description: '5 if not given.' },
    },
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

const GET_EXERCISE_STATS = {
  name: 'getExerciseStats',
  description:
    'How the student is doing with an exercise: their attempts, how many times they ran the tests and how many of those runs failed, which tests fail now, the hints they asked for and the level reached. The exercise open now if `exercise` is not given; outside an exercise, say which.',
  use: 'query',
  webMcp: true,
  inputSchema: {
    type: 'object',
    properties: {
      exercise: {
        ...SEARCH_TEXT,
        description: 'The id of an assigned exercise or words of its title.',
      },
    },
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

const GET_SETTINGS = {
  name: 'getSettings',
  description:
    "The student's settings: colour theme (light, dark or the system's) and colour palette, language of the interface, tutor reactions, animated emojis, proactive tutor, the mascot's accessories, whether the mascot shows outside the exercises and keeps its conversation in the account, and the voice: whether it is on, its speed, reading the answers aloud, the ring of a call and interrupting the tutor by speaking or with the Control key.",
  use: 'query',
  webMcp: true,
  inputSchema: NO_PARAMETERS,
} as const satisfies TutorToolDefinition;

const OPEN_EXERCISE = {
  name: 'openExercise',
  description:
    "Opens one of the student's assigned exercises. Give what the student asked for, combined as needed: `exercise`, its id (from searchExercises), words of its title (the pending ones first) or `next` for the one the catalog suggests; `text`, words of a topic or a block, for the first match still to pass; `difficulty`; and `subject`, whenever the student names one, to choose only among its exercises. «A hard one of loops of Cliente» is text `loops`, difficulty `advanced` and subject `Cliente`. Optionally an earlier attempt, by its number.",
  use: 'confirm',
  webMcp: true,
  inputSchema: {
    type: 'object',
    properties: {
      exercise: {
        ...SEARCH_TEXT,
        description: 'The id of an assigned exercise, words of its title, or `next`.',
      },
      text: { ...SEARCH_TEXT, description: 'Words of a topic or a block.' },
      difficulty: { type: 'string', enum: DIFFICULTY_VALUES },
      subject: { ...SEARCH_TEXT, description: 'Words of the name of a subject.' },
      attempt: { type: 'integer', minimum: 1, maximum: 50 },
    },
    minProperties: 1,
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

/** The pages of the student's area the tutor can go to, and where the student may be (7.4k2). */
export const STUDENT_PAGES = ['catalog', 'settings', 'data'] as const;

export type StudentPage = (typeof STUDENT_PAGES)[number];

const NAVIGATE = {
  name: 'navigate',
  description:
    "Goes to a page of the student's area: `catalog`, the exercises with the progress of each subject (optionally the tab of a subject); `settings`; or `data`, which explains what the app records about the student, what for and who sees it, with no progress nor figures.",
  use: 'confirm',
  webMcp: true,
  inputSchema: {
    type: 'object',
    properties: {
      to: { type: 'string', enum: STUDENT_PAGES },
      subject: { ...SEARCH_TEXT, description: 'For the catalog: words of the name of a subject.' },
    },
    required: ['to'],
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

const HIGHLIGHT_LINES = {
  name: 'highlightLines',
  description:
    "Marks lines of the student's code in the editor, each with an optional short note next to it in words (never code), such as «check this condition». An empty list clears the marks.",
  use: 'view',
  webMcp: true,
  inputSchema: {
    type: 'object',
    properties: {
      lines: {
        type: 'array',
        maxItems: MAX_HIGHLIGHTS,
        items: {
          type: 'object',
          properties: {
            line: { type: 'integer', minimum: 1, maximum: 999 },
            note: { type: 'string', minLength: 1, maxLength: MAX_NOTE_LENGTH },
          },
          required: ['line'],
          additionalProperties: false,
        },
      },
    },
    required: ['lines'],
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

const POINT_AT = {
  name: 'pointAt',
  description:
    'Draws attention to a part of the screen of the exercise: an example of the statement (by its number, from 1), the first test that fails in the results, or the hidden tests.',
  use: 'view',
  webMcp: true,
  inputSchema: {
    type: 'object',
    properties: {
      target: { type: 'string', enum: ['example', 'failingTest', 'hiddenTests'] },
      example: { type: 'integer', minimum: 1, maximum: 20 },
    },
    required: ['target'],
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

const SET_LAYOUT = {
  name: 'setLayout',
  description:
    'Changes the layout of the screen of the exercise: the code expanded or not, the tutor docked to the right or floating, or, on a phone, the tab shown.',
  use: 'view',
  webMcp: true,
  inputSchema: {
    type: 'object',
    properties: {
      codeExpanded: { type: 'boolean' },
      tutor: { type: 'string', enum: ['docked', 'floating'] },
      tab: { type: 'string', enum: ['exercise', 'code', 'tutor'] },
    },
    minProperties: 1,
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

/** SPEECH_RATES and RING_STYLES of core/speech (7.4l): this file has no imports, as above. */
const SPEECH_RATE_VALUES = ['slow', 'normal', 'fast'] as const;
const RING_STYLE_VALUES = ['trill', 'bells', 'drops', 'melody'] as const;

const UPDATE_SETTINGS = {
  name: 'updateSettings',
  description:
    "Changes the student's settings at once, only the ones given, and the student can undo it. Changing the language reloads the page, so it waits for the student to press a button. The voice itself, interrupting by speaking, showing the mascot and keeping its conversation are changed by the student in Settings, never here.",
  use: 'view',
  webMcp: true,
  inputSchema: {
    type: 'object',
    properties: {
      theme: { type: 'string', enum: ['light', 'dark', 'system'] },
      palette: { type: 'string', enum: ['green', 'blue', 'violet', 'terracotta'] },
      language: { type: 'string', enum: ['es', 'en', 'ca'] },
      reactions: { type: 'string', enum: ['full', 'reduced', 'off'] },
      animatedEmojis: { type: 'boolean' },
      proactive: { type: 'boolean' },
      mascotHeadset: { type: 'boolean' },
      mascotBowTie: { type: 'boolean' },
      mascotBoneCursor: { type: 'boolean' },
      speechRate: { type: 'string', enum: SPEECH_RATE_VALUES },
      readAloud: { type: 'boolean', description: 'Reads the answers aloud, with the voice on.' },
      ringStyle: { type: 'string', enum: RING_STYLE_VALUES, description: 'The ring of a call.' },
      controlInterrupts: {
        type: 'boolean',
        description: 'The Control key silences the tutor in a call.',
      },
    },
    minProperties: 1,
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

/** Optionally only the subjects whose name has these words, as getMyProgress. */
const SUBJECT_FILTER = {
  type: 'object',
  properties: { subject: { ...SEARCH_TEXT, description: 'Words of the name of a subject.' } },
  additionalProperties: false,
} as const;

/** The most days a query of dates looks ahead or back: a term. */
export const MAX_QUERY_DAYS = 120;

/*
 * What the student can know of themselves (7.4k4, D-144): the queries of their dates, their
 * difficulties, their activity, their account and the help. Never anything of their classmates,
 * the hidden tests, what only the teacher sees nor the setting of the system or the AI.
 */
const GET_DEADLINES = {
  name: 'getDeadlines',
  description:
    "The due dates of the student's assigned exercises not submitted yet: those overdue and those due in the next `days` (30 if not given), each with its id, title, subject, status, due date and time as the student reads them, and the days left (negative when overdue), the soonest first. Also today's date (`today`): use it when the student asks what day it is. Say the dates as given.",
  use: 'query',
  webMcp: true,
  inputSchema: {
    type: 'object',
    properties: {
      subject: { ...SEARCH_TEXT, description: 'Words of the name of a subject.' },
      days: { type: 'integer', minimum: 1, maximum: MAX_QUERY_DAYS },
    },
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

const GET_MY_DIFFICULTIES = {
  name: 'getMyDifficulties',
  description:
    'Where the student struggles, by topic and by block: of the exercises of each, how many are passed, failing or in progress, the runs of the tests, the hints asked for and their highest level, and those where they got stuck (the same test failing run after run). The hardest first. Not for counting what is left: getMyProgress.',
  use: 'query',
  webMcp: true,
  inputSchema: SUBJECT_FILTER,
} as const satisfies TutorToolDefinition;

const GET_MY_ACTIVITY = {
  name: 'getMyActivity',
  description:
    'When the student worked, week by week, over the last `days` (28 if not given): the exercises started, last worked on and submitted each week, and the days since they last worked.',
  use: 'query',
  webMcp: true,
  inputSchema: {
    type: 'object',
    properties: { days: { type: 'integer', minimum: 7, maximum: MAX_QUERY_DAYS } },
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

const GET_TUTOR_QUOTA = {
  name: 'getTutorQuota',
  description:
    'How many questions the student may still ask the tutor: in this minute and in the last 24 hours (one count for every conversation with the tutor), and when the next one is freed if none is left.',
  use: 'query',
  webMcp: true,
  inputSchema: NO_PARAMETERS,
} as const satisfies TutorToolDefinition;

const GET_MY_ACCOUNT = {
  name: 'getMyAccount',
  description:
    "The student's account and groups: their name and email, and each group with its class, subject, school year and the name of its teacher.",
  use: 'query',
  webMcp: true,
  inputSchema: NO_PARAMETERS,
} as const satisfies TutorToolDefinition;

const GET_BLOCKS = {
  name: 'getBlocks',
  description:
    'The blocks of each subject of the student, in their order: their title, how many exercises they have and how many are passed, and the nearest due date of those not submitted.',
  use: 'query',
  webMcp: true,
  inputSchema: SUBJECT_FILTER,
} as const satisfies TutorToolDefinition;

const GET_EXERCISE_INFO = {
  name: 'getExerciseInfo',
  description:
    'What an assigned exercise asks: its title, statement, topics, difficulty, block, subject, due date, the function to write with its parameters, and the examples of the statement with what they should return. Never the hidden tests.',
  use: 'query',
  webMcp: true,
  inputSchema: {
    type: 'object',
    properties: {
      exercise: {
        ...SEARCH_TEXT,
        description: 'The id of an assigned exercise or words of its title.',
      },
    },
    required: ['exercise'],
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

const GET_GUIDE_STEPS = {
  name: 'getGuideSteps',
  description:
    'The guided help of the app (behind the question mark of the top bar): each task with what it achieves, whether it is one of the first steps and whether the student already did it. With `task`, the steps of the tasks whose title has those words, to explain how to do it.',
  use: 'query',
  webMcp: true,
  inputSchema: {
    type: 'object',
    properties: { task: { ...SEARCH_TEXT, description: 'Words of the title of a task.' } },
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

const GET_TEACHER_VIEW = {
  name: 'getTeacherView',
  description:
    "What the student's teachers see of their work in each exercise, as the page of the student shows it to them: runs, hints and their level, getting stuck, help asked for, characters pasted or dropped into the editor, and the times they left the window with how long. Only when the student asks what their teacher sees or records of them.",
  use: 'query',
  webMcp: true,
  inputSchema: SUBJECT_FILTER,
} as const satisfies TutorToolDefinition;

/**
 * The queries whose data the chat can draw (7.4k4b, D-149): those with figures to compare or rows
 * to read. The rest (the account, the quota, the settings, the guide) say better in words.
 */
export const SHOWN_QUERIES = [
  'getMyProgress',
  'getDeadlines',
  'getMyDifficulties',
  'getMyActivity',
  'getBlocks',
  'getExerciseStats',
  'searchExercises',
  'getTeacherView',
] as const;

export type ShownQuery = (typeof SHOWN_QUERIES)[number];

/** How the chat draws them: the card of the progress, a chart or a table (7.4k4b). */
export const DATA_VIEWS = ['progress', 'bar', 'pie', 'donut', 'table'] as const;

export type DataViewKind = (typeof DATA_VIEWS)[number];

/*
 * What the tutor shows in the chat (7.4k4, D-144): the data of a query drawn by the app, and the
 * replies the student may choose. Only our chat draws them, so no agent of WebMCP has them.
 */
const SHOW_DATA = {
  name: 'showData',
  description:
    'Shows under your message the data of a query of this answer, drawn by the app: `progress`, the card of getMyProgress (passed of assigned, those ready to submit first, each subject); `bar`, a bar chart to compare (topics, blocks, weeks, subjects); `pie` or `donut`, the parts of a whole (the exercises by status, the runs that passed and failed); `table`, rows to read (due dates, exercises, blocks, what the teacher sees). The app draws the figures of the query, so do not list them again: say in a sentence what stands out. Only with a query of this answer; if the form does not fit its data, the app picks one that does.',
  use: 'display',
  webMcp: false,
  inputSchema: {
    type: 'object',
    properties: {
      query: { type: 'string', enum: SHOWN_QUERIES },
      as: { type: 'string', enum: DATA_VIEWS },
    },
    required: ['query', 'as'],
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

/** The replies the tutor suggests at most, with the field always there for another one. */
export const MAX_SUGGESTED_REPLIES = 3;

/** A suggested reply is a few words the student would say, never a text to read. */
export const MAX_REPLY_LENGTH = 60;

const SUGGEST_REPLIES = {
  name: 'suggestReplies',
  description:
    'Two or three short replies the student might give next, in their words and in the first person, as buttons under your message (they can always write another one): when your message asks them something or offers a choice. Words, never code, and never a way to ask for the solution.',
  use: 'display',
  webMcp: false,
  inputSchema: {
    type: 'object',
    properties: {
      replies: {
        type: 'array',
        minItems: 2,
        maxItems: MAX_SUGGESTED_REPLIES,
        items: { type: 'string', minLength: 1, maxLength: MAX_REPLY_LENGTH },
      },
    },
    required: ['replies'],
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

/** The longest line a fix may write, which is far more than a line of a first-year exercise. */
export const MAX_FIX_LINE_LENGTH = 200;

/**
 * The tools only our tutor has (2.5f, D-047): they touch the code or the submission, so they pass
 * through our validator and our rules, never through WebMCP, and the student presses their button.
 */
const INSERT_SKELETON = {
  name: 'insertSkeleton',
  description:
    'Puts the empty skeleton of the function of the exercise in the editor, with these names for its parameters. The server adds it with the skeleton of the answer.',
  use: 'confirm',
  webMcp: false,
  fromServer: true,
  inputSchema: {
    type: 'object',
    properties: {
      parameters: {
        type: 'array',
        maxItems: 8,
        items: { type: 'string', minLength: 1, maxLength: 30 },
      },
    },
    required: ['parameters'],
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

const FORMAT_CODE = {
  name: 'formatCode',
  description: "Puts the student's code in order: indentation, spaces, semicolons and braces.",
  use: 'confirm',
  webMcp: false,
  inputSchema: NO_PARAMETERS,
} as const satisfies TutorToolDefinition;

const RUN_TESTS = {
  name: 'runTests',
  description: "Runs every test of the exercise with the student's code, as «Ejecutar» does.",
  use: 'confirm',
  webMcp: false,
  inputSchema: NO_PARAMETERS,
} as const satisfies TutorToolDefinition;

const SUBMIT_ATTEMPT = {
  name: 'submitAttempt',
  description:
    'Submits the exercise, only when it passes every test: the student confirms it in the usual dialog, and then the code cannot change.',
  use: 'confirm',
  webMcp: false,
  inputSchema: NO_PARAMETERS,
} as const satisfies TutorToolDefinition;

const PROPOSE_FIX = {
  name: 'proposeFix',
  description:
    'Fixes a slip of writing that keeps the code from running: a bracket, a semicolon, a comma or a quote missing or left over, or a misspelt name (`retrun`, `lenght`, `Math.flor`). One line, as it should be (`code`), or a new line with only what closes (`insert`). Never what makes the tests fail: the server turns down any other change.',
  use: 'confirm',
  webMcp: false,
  inputSchema: {
    type: 'object',
    properties: {
      line: { type: 'integer', minimum: 1, maximum: 999 },
      code: { type: 'string', maxLength: MAX_FIX_LINE_LENGTH },
      insert: { type: 'boolean', description: 'Adds `code` as a new line before `line`.' },
    },
    required: ['line', 'code'],
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

/** Every tool, by name, with the literal types of its schema (Angular infers the arguments). */
export const TUTOR_TOOL = {
  getMyProgress: GET_MY_PROGRESS,
  searchExercises: SEARCH_EXERCISES,
  getExerciseStats: GET_EXERCISE_STATS,
  getDeadlines: GET_DEADLINES,
  getMyDifficulties: GET_MY_DIFFICULTIES,
  getMyActivity: GET_MY_ACTIVITY,
  getTutorQuota: GET_TUTOR_QUOTA,
  getMyAccount: GET_MY_ACCOUNT,
  getBlocks: GET_BLOCKS,
  getExerciseInfo: GET_EXERCISE_INFO,
  getGuideSteps: GET_GUIDE_STEPS,
  getTeacherView: GET_TEACHER_VIEW,
  getSettings: GET_SETTINGS,
  openExercise: OPEN_EXERCISE,
  navigate: NAVIGATE,
  highlightLines: HIGHLIGHT_LINES,
  pointAt: POINT_AT,
  setLayout: SET_LAYOUT,
  updateSettings: UPDATE_SETTINGS,
  showData: SHOW_DATA,
  suggestReplies: SUGGEST_REPLIES,
  insertSkeleton: INSERT_SKELETON,
  formatCode: FORMAT_CODE,
  runTests: RUN_TESTS,
  submitAttempt: SUBMIT_ATTEMPT,
  proposeFix: PROPOSE_FIX,
} as const;

export type TutorToolName = keyof typeof TUTOR_TOOL;

/** Every tool, in the order the model sees them and the calls are kept. */
export const TUTOR_TOOLS: readonly TutorToolDefinition[] = Object.values(TUTOR_TOOL);

/**
 * The tools of the general conversation (7.4k, D-138): those of the whole area of the student, which
 * work outside an exercise. None reads or touches an attempt.
 */
export const GENERAL_TUTOR_TOOLS: readonly TutorToolName[] = [
  'getMyProgress',
  'searchExercises',
  'getExerciseStats',
  'getDeadlines',
  'getMyDifficulties',
  'getMyActivity',
  'getTutorQuota',
  'getMyAccount',
  'getBlocks',
  'getExerciseInfo',
  'getGuideSteps',
  'getTeacherView',
  'getSettings',
  'openExercise',
  'navigate',
  'updateSettings',
  'showData',
  'suggestReplies',
];

/** Whether the general conversation has that tool (D-138): any other one is dropped. */
export function isGeneralTool(name: string): boolean {
  return (GENERAL_TUTOR_TOOLS as readonly string[]).includes(name);
}

/** Whether the chat draws that tool under the answer, and nothing runs it (7.4k4b). */
export function isDisplayTool(name: string): boolean {
  return TUTOR_TOOLS.some((tool) => tool.name === name && tool.use === 'display');
}

/**
 * A call of the model to a tool, once checked against the catalog of its conversation: the student's
 * tools, or the teacher's (`teacher-tools.ts`, 7.4o2).
 */
export interface ToolCall {
  readonly name: string;
  readonly arguments: Readonly<Record<string, unknown>>;
  /** What `showData` draws: the result of its query, added by the server (7.4k4b). */
  readonly data?: unknown;
}

/** The queries the model asks for, or the actions it takes, in one answer: more would be noise. */
export const MAX_TOOL_CALLS = 3;

export type ToolCheck =
  | { readonly ok: true; readonly value: Readonly<Record<string, unknown>> }
  | { readonly ok: false; readonly error: string };

/**
 * Checks the arguments of a call against the schema of its tool. Neither Angular nor WebMCP do it,
 * and the model or an agent may send anything: every `execute` and the Edge Function call this.
 */
export function checkToolArguments(schema: ToolSchema, value: unknown): ToolCheck {
  const error = problemOf(schema, value, 'arguments');
  return error
    ? { ok: false, error }
    : { ok: true, value: value as Readonly<Record<string, unknown>> };
}

function problemOf(schema: ToolSchema, value: unknown, path: string): string | null {
  switch (schema.type) {
    case 'string':
      if (typeof value !== 'string') return `${path}: expected a string`;
      if (schema.enum && !schema.enum.includes(value)) {
        return `${path}: one of ${schema.enum.join(', ')}`;
      }
      if (schema.minLength !== undefined && value.length < schema.minLength) {
        return `${path}: at least ${schema.minLength} characters`;
      }
      if (schema.maxLength !== undefined && value.length > schema.maxLength) {
        return `${path}: at most ${schema.maxLength} characters`;
      }
      return null;
    case 'integer':
      if (!Number.isInteger(value)) return `${path}: expected an integer`;
      if (schema.minimum !== undefined && (value as number) < schema.minimum) {
        return `${path}: at least ${schema.minimum}`;
      }
      if (schema.maximum !== undefined && (value as number) > schema.maximum) {
        return `${path}: at most ${schema.maximum}`;
      }
      return null;
    case 'boolean':
      return typeof value === 'boolean' ? null : `${path}: expected true or false`;
    case 'array':
      return arrayProblem(schema, value, path);
    case 'object':
      return objectProblem(schema, value, path);
  }
}

function arrayProblem(
  schema: Extract<ToolSchema, { type: 'array' }>,
  value: unknown,
  path: string,
): string | null {
  if (!Array.isArray(value)) return `${path}: expected a list`;
  if (schema.minItems !== undefined && value.length < schema.minItems) {
    return `${path}: at least ${schema.minItems} items`;
  }
  if (schema.maxItems !== undefined && value.length > schema.maxItems) {
    return `${path}: at most ${schema.maxItems} items`;
  }
  for (const [index, item] of value.entries()) {
    const problem = problemOf(schema.items, item, `${path}[${index}]`);
    if (problem) return problem;
  }
  return null;
}

function objectProblem(schema: ObjectSchema, value: unknown, path: string): string | null {
  if (!isRecord(value)) return `${path}: expected an object`;
  for (const name of schema.required ?? []) {
    if (value[name] === undefined) return `${path}.${name}: required`;
  }
  const present = Object.entries(value).filter(([, property]) => property !== undefined);
  if (schema.minProperties !== undefined && present.length < schema.minProperties) {
    return `${path}: at least ${schema.minProperties} properties`;
  }
  for (const [name, property] of present) {
    const propertySchema = schema.properties[name];
    if (!propertySchema) return `${path}.${name}: not expected`;
    const problem = problemOf(propertySchema, property, `${path}.${name}`);
    if (problem) return problem;
  }
  return null;
}

/**
 * The data of each `showData` (7.4k4b, D-149): the result of its query in this answer, which the
 * server adds and the chat draws, so no figure comes from the model; kept with the turn, it draws the
 * same after a reload. One whose query was not made in this answer, or failed, is dropped.
 */
export function withShownData<
  T extends { readonly name: string; readonly arguments: Readonly<Record<string, unknown>> },
>(
  actions: readonly T[],
  results: readonly { readonly name: string; readonly result: unknown }[] = [],
): (T & { readonly data?: unknown })[] {
  return actions.flatMap((action) => {
    if (action.name !== SHOW_DATA.name) return [action];
    const result = results.find((each) => each.name === action.arguments['query'])?.result;
    return result === undefined || (isRecord(result) && 'error' in result)
      ? []
      : [{ ...action, data: result }];
  });
}

/** The calls of one kind: the queries, or the actions (views and those the student confirms). */
export type ToolCallKind = 'query' | 'action';

/**
 * The calls the model asked for, as an object with the arguments of each tool by its name: those of
 * the kind asked for, in the order of the catalog and no more than MAX_TOOL_CALLS. What is not in the
 * catalog, is of the other kind or has wrong arguments is dropped, and said, never run. The catalog
 * is that of the conversation (7.4o2): the student's tools by default, or the teacher's, so neither
 * conversation can run a tool of the other.
 */
export function toolCallsOf(
  asked: unknown,
  kind: ToolCallKind,
  catalog: readonly TutorToolDefinition[] = TUTOR_TOOLS,
): { readonly calls: readonly ToolCall[]; readonly dropped: readonly string[] } {
  if (!isRecord(asked)) return { calls: [], dropped: [] };
  const named = Object.entries(asked).filter(([, value]) => value !== null);
  const dropped = named
    .filter(([name, value]) => {
      const tool = catalog.find((candidate) => candidate.name === name);
      return !tool || kindOf(tool.use) !== kind || !checkToolArguments(tool.inputSchema, value).ok;
    })
    .map(([name]) => name);
  const calls = catalog
    .filter(
      (tool) =>
        kindOf(tool.use) === kind && asked[tool.name] != null && !dropped.includes(tool.name),
    )
    .slice(0, MAX_TOOL_CALLS)
    .map((tool) => ({
      name: tool.name,
      arguments: asked[tool.name] as Readonly<Record<string, unknown>>,
    }));
  return { calls, dropped };
}

function kindOf(use: ToolUse): ToolCallKind {
  return use === 'query' ? 'query' : 'action';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
