// With its extension, so the Edge Function finds it too: a type-only import may have it (7.4o2)
import type { TutorToolDefinition } from './tutor-tools.ts';

/*
 * The tools of the teacher's area (7.4l, D-047, D-173), in the format of the contract: the agents of
 * the browser call them through WebMCP and, since 7.4o, the teacher's mascot (D-174). They read what
 * the teacher's own screens already show, with their session and its row level security, and change
 * nothing without the teacher confirming it in a dialog of the app. Apart from the student's
 * (`tutor-tools.ts`): neither contract lists the tools of the other. The Edge Function imports this
 * file as it is, so it imports nothing but the types of the contract.
 */

/** Words of a name, or an id: what the agent says of a group, a block, a student or an exercise. */
const NAME = { type: 'string', minLength: 1, maxLength: 120 } as const;

const GROUP = {
  ...NAME,
  description:
    'The id of a group or words of its name, its subject or its school year: «DAW A», «Programación 2026/27».',
} as const;

const GET_TEACHER_GROUPS = {
  name: 'getTeacherGroups',
  description:
    "The teacher's groups (every group for the administration): each with its id, its name with the subject, its school year, whether it is this year's, whether the tutor is off for an exam, and its blocks in order with their id, title and whether the students see them. Those of this school year only, unless `includePast`.",
  use: 'query',
  webMcp: true,
  inputSchema: {
    type: 'object',
    properties: { includePast: { type: 'boolean' } },
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

const GET_STUCK_STUDENTS = {
  name: 'getStuckStudents',
  description:
    'Who needs the teacher now, as the queue of the live panel: of each group of this school year (or only `group`), the students working in the last hour who called the teacher, used up the hints, fail the same test run after run, keep telling the tutor they cannot go on, say its answers do not help or ask for hints without trying them; each with the exercise, its block, the reason with its figures, the minutes they have waited and the id of the attempt (for openTeacherPage). Those the teacher already attended in the panel are listed too.',
  use: 'query',
  webMcp: true,
  inputSchema: {
    type: 'object',
    properties: { group: GROUP },
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

const GET_BLOCK_PROGRESS = {
  name: 'getBlockProgress',
  description:
    'How a group is doing, as the history shows it, counting only the attempt that counts of each student and exercise: the students enrolled and, for each block, how many worked on it, the share of exercises solved, the hints per exercise, the median minutes to submit one and who got stuck. With `block`, only that block, with each of its exercises and its due dates (on time, late and who is missing). `group` may be left out when the teacher has only one group this year.',
  use: 'query',
  webMcp: true,
  inputSchema: {
    type: 'object',
    properties: {
      group: GROUP,
      block: { ...NAME, description: 'The id of a block of the group or words of its title.' },
    },
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

const GET_STUDENT_SUMMARY = {
  name: 'getStudentSummary',
  description:
    "What the page of a student shows of them, in each of the teacher's groups they are in: their exercises by status, the trend of their hints from the first block to the last, what stands out of how they work (stuck, submitted after pasting a lot with few runs, asked for the last hint, said the tutor did not help, called the teacher, practised again) with its exercises, and each block with its figures. Facts, never a verdict. The student is found among those of this school year's groups, or of `group`.",
  use: 'query',
  webMcp: true,
  inputSchema: {
    type: 'object',
    properties: {
      student: { ...NAME, description: 'The id of a student or words of their name.' },
      group: GROUP,
    },
    required: ['student'],
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

/** The pages of the teacher's area an agent can open (7.4l). */
export const TEACHER_PAGES = [
  'live',
  'history',
  'blocks',
  'exercises',
  'groups',
  'student',
] as const;

export type TeacherPage = (typeof TEACHER_PAGES)[number];

const OPEN_TEACHER_PAGE = {
  name: 'openTeacherPage',
  description:
    'Opens a page of the teacher: `live`, the live panel of `group`; `history`, the history of `group`; `blocks`, the blocks of `group` (where assignExercise works); `exercises`, the bank; `groups`; or `student`, the page of `student`. With `attempt` (an id from getStuckStudents), the detail of that attempt, from the live panel or from the page of `student`. Changes nothing.',
  use: 'confirm',
  webMcp: true,
  inputSchema: {
    type: 'object',
    properties: {
      to: { type: 'string', enum: TEACHER_PAGES },
      group: GROUP,
      student: { ...NAME, description: 'The id of a student or words of their name.' },
      attempt: { type: 'string', minLength: 1, maxLength: 64 },
    },
    required: ['to'],
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

/** Declared by the page of the blocks: it assigns in the group shown, which updates at once. */
export const ASSIGN_EXERCISE = {
  name: 'assignExercise',
  description:
    "Assigns an exercise of the bank to a block of the group shown in the blocks page, at the end of the block, once the teacher confirms it in a dialog: nothing changes if they cancel. The exercise is searched among those of the group's subject that are not archived. Answers whether it was assigned.",
  use: 'confirm',
  webMcp: true,
  inputSchema: {
    type: 'object',
    properties: {
      exercise: { ...NAME, description: 'The id of an exercise or words of its title.' },
      block: { ...NAME, description: 'The id of a block of the group or words of its title.' },
    },
    required: ['exercise', 'block'],
    additionalProperties: false,
  },
} as const satisfies TutorToolDefinition;

/** The tools of the whole area, by name: the route declares them (teacher.routes.ts). */
export const TEACHER_TOOL = {
  getTeacherGroups: GET_TEACHER_GROUPS,
  getStuckStudents: GET_STUCK_STUDENTS,
  getBlockProgress: GET_BLOCK_PROGRESS,
  getStudentSummary: GET_STUDENT_SUMMARY,
  openTeacherPage: OPEN_TEACHER_PAGE,
} as const;

/**
 * Every tool of the teacher's mascot (7.4o, D-174), in the order the model sees them: those of the
 * area and the one of the blocks, which only works there. None of the student's.
 */
export const TEACHER_TUTOR_TOOLS: readonly TutorToolDefinition[] = [
  ...Object.values(TEACHER_TOOL),
  ASSIGN_EXERCISE,
];

/** Whether the teacher's conversation has that tool: any other one is dropped (D-174). */
export function isTeacherTool(name: string): boolean {
  return TEACHER_TUTOR_TOOLS.some((tool) => tool.name === name);
}
