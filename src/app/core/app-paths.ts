/**
 * URL segments of each area and screen (2.2), written only here. The route configs use the
 * segments; links, redirects and guards use the absolute paths of APP_PATHS, built from them.
 * Development pages have their own in `dev/dev-paths.ts`, so production does not carry them.
 */
export const SEGMENTS = {
  login: 'login',
  /** The password given by the administration, changed on the first sign-in (7.4i3). */
  passwordChange: 'contrasena-nueva',
  student: { area: 'alumno', exercise: 'ejercicio', settings: 'ajustes', data: 'datos' },
  teacher: {
    area: 'docente',
    live: 'en-vivo',
    history: 'historico',
    exercises: 'ejercicios',
    /** The form of a new exercise, under the bank. */
    newExercise: 'nuevo',
    /** The blocks of a group and what is assigned in them (4.3b). */
    blocks: 'bloques',
    groups: 'grupos',
    /** The page of a student (7.4j): `alumnos/:studentId`. */
    students: 'alumnos',
  },
  admin: {
    area: 'admin',
    users: 'usuarios',
    system: 'sistema',
    /** The subjects of the groups (7.4k5: before, a section of Sistema). */
    subjects: 'asignaturas',
    /** What the students sent with «Informar de un problema» (7.4k5). */
    reports: 'informes',
  },
} as const;

const { student, teacher, admin } = SEGMENTS;

/** Absolute paths of the screens, for `routerLink`, `navigateByUrl` and redirects. */
export const APP_PATHS = {
  /** Leads to the home of the role, or to the login without a session (homeRedirect). */
  root: '/',
  login: `/${SEGMENTS.login}`,
  passwordChange: `/${SEGMENTS.passwordChange}`,
  student: {
    catalog: `/${student.area}`,
    /** The workspace of an exercise as assigned in a block (2.5c): its attempts are those of the assignment. */
    exercise: (assignmentId: string) => `/${student.area}/${student.exercise}/${assignmentId}`,
    settings: `/${student.area}/${student.settings}`,
    data: `/${student.area}/${student.data}`,
  },
  teacher: {
    live: `/${teacher.area}/${teacher.live}`,
    attempt: (attemptId: string) => `/${teacher.area}/${teacher.live}/${attemptId}`,
    history: `/${teacher.area}/${teacher.history}`,
    /** The detail of an attempt opened from the history (7.4d): it goes back there. */
    historyAttempt: (attemptId: string) => `/${teacher.area}/${teacher.history}/${attemptId}`,
    exercises: `/${teacher.area}/${teacher.exercises}`,
    newExercise: `/${teacher.area}/${teacher.exercises}/${teacher.newExercise}`,
    /** The form of an exercise of the bank (4.3). */
    exercise: (exerciseId: string) => `/${teacher.area}/${teacher.exercises}/${exerciseId}`,
    blocks: `/${teacher.area}/${teacher.blocks}`,
    groups: `/${teacher.area}/${teacher.groups}`,
    /** The page of a student of the groups of the user (7.4j). */
    student: (studentId: string) => `/${teacher.area}/${teacher.students}/${studentId}`,
    /** The detail of an attempt opened from the page of its student: it goes back there. */
    studentAttempt: (studentId: string, attemptId: string) =>
      `/${teacher.area}/${teacher.students}/${studentId}/${attemptId}`,
  },
  admin: {
    users: `/${admin.area}/${admin.users}`,
    system: `/${admin.area}/${admin.system}`,
    subjects: `/${admin.area}/${admin.subjects}`,
    reports: `/${admin.area}/${admin.reports}`,
  },
} as const;

/**
 * Query parameter of the login and of the page of the first password with the page to come back to
 * (roleGuard, afterSignInPath).
 */
export const REDIRECT_PARAM = 'redirect';

/** Query parameters of the student's screens (2.5c), part of the URLs like the segments. */
export const STUDENT_PARAMS = {
  /** The tab of the catalog: the id of the group. */
  group: 'grupo',
  /** The attempt of the workspace, by its number; without it, the latest. */
  attempt: 'intento',
  /** Filters of the catalog (7.4h1): the text searched for in the titles and contents. */
  search: 'buscar',
  /** The status of the exercises shown, as `STATUS_FILTERS` names it. */
  status: 'estado',
} as const;

/** The value of `?asignatura=` that shows the whole bank (4.3). */
export const ALL_SUBJECTS = 'todas';

/** The value of `?bloque=` that follows the whole group in the live panel (D-068). */
export const TEACHER_ALL_BLOCKS = 'todos';

/** Query parameters of the teacher's screens (D-046), part of the URLs like the segments. */
export const TEACHER_PARAMS = {
  /** The group followed live, or whose blocks are shown: its id. */
  group: 'grupo',
  /** The class whose groups and students are shown (5.2d): its id. */
  class: 'clase',
  /** The block of that group: its id, or `todos` for the whole group live. */
  block: 'bloque',
  /** The exercise a new one copies («Duplicar», 4.3): its id. */
  copy: 'copia',
  /** Filters of the exercise bank (4.3): the text searched for. */
  search: 'buscar',
  /** The subjects of the bank: the id of one, or `todas`; without it, those of the user. */
  subject: 'asignatura',
  /** The difficulty of the bank. */
  difficulty: 'dificultad',
  /** Only the exercises the user wrote: any value. */
  mine: 'mios',
  /** The archived exercises instead of the others (4.3d): any value. */
  archived: 'archivados',
  /** The page of the bank, from 1. */
  page: 'pagina',
  /** The filter of the students of the live panel (4.1e): `ayuda`, `parados`… */
  filter: 'filtro',
  /** Where the page of a student was opened from, to go back there: `OPENED_FROM_LIVE`. */
  openedFrom: 'desde',
} as const;

/** The value of `TEACHER_PARAMS.openedFrom` in the links of the live panel. */
export const OPENED_FROM_LIVE = 'en-vivo';

/** Query parameters of the users of the administration (5.1b), part of the URL like the others. */
export const ADMIN_PARAMS = {
  /** The text searched for in the names and emails. */
  search: 'buscar',
  /** One role: `student`, `teacher` or `admin`. */
  role: 'rol',
  /** The accounts by status: `desactivadas` or `todas`; without it, the active ones. */
  status: 'estado',
  /** The students by situation (5.2g): `en-clase`, `sin-clase` or `terminados`. */
  situation: 'situacion',
  /** `baja`: only who asked for the deletion of their data (7.4e). */
  request: 'peticion',
  /** The page of the list, from 1. */
  page: 'pagina',
} as const;

/** Query parameters of the reports of the tutor (7.4k5), part of the URL like the others. */
export const REPORT_PARAMS = {
  /** The text searched for in the student, the exercise and what they wrote. */
  search: 'buscar',
  /** `revisados` or `todos`; without it, the ones still to review. */
  status: 'estado',
  /** The page of the list, from 1. */
  page: 'pagina',
} as const;

/** The values of `REPORT_PARAMS.status`; without one, the reports still to review. */
export const REPORT_STATUS_PARAMS = { reviewed: 'revisados', all: 'todos' } as const;

/** Query parameters of «Asignaturas» (7.4k5). */
export const SUBJECT_PARAMS = {
  /** The text searched for in the names, in any language. */
  search: 'buscar',
  /** The page of the list, from 1. */
  page: 'pagina',
} as const;

/** The value of `ADMIN_PARAMS.request` that shows who asked for the deletion of their data. */
export const DELETION_REQUEST_PARAM = 'baja';
