import { inject, type Provider, signal } from '@angular/core';

import { SEGMENTS } from '../../core/app-paths';
import { LanguageService } from '../../core/i18n/language-service';
import { GroupService } from '../../data/group-service';
import type { SessionTurn, ToolRequest } from '../../data/tutor';
import { TEACHER_TOOL, type TeacherPage } from '../../data/tutor/teacher-tools';
import { TutorService } from '../../data/tutor-service';
import { MASCOT_AREA, type MascotArea, type ModelPrivacy } from '../../mascot/mascot-area';
import { StudentAliases } from './student-aliases';
import { TEACHER_TOOL_LABELS } from './teacher-tool-labels';

/** Where the teacher's conversation of this session is kept in the tab, apart from the student's. */
export const TEACHER_MASCOT_STORAGE = 'teacher';

/** The page of the area under each segment of its address. */
const PAGES_AT: Readonly<Record<string, TeacherPage>> = {
  [SEGMENTS.teacher.live]: 'live',
  [SEGMENTS.teacher.history]: 'history',
  [SEGMENTS.teacher.exercises]: 'exercises',
  [SEGMENTS.teacher.blocks]: 'blocks',
  [SEGMENTS.teacher.groups]: 'groups',
  [SEGMENTS.teacher.students]: 'student',
};

/** The arguments that take `openTeacherPage` somewhere else than the page as it opens. */
const SOMEWHERE_IN_IT = ['group', 'student', 'attempt'];

/**
 * The page of the teacher's area at that address (7.4o), which the mascot sends with each question:
 * the page itself or a student's, not the detail of an attempt or an exercise, which it cannot
 * open alone.
 */
export function teacherPageAt(url: string): TeacherPage | undefined {
  const [area, segment, id, more] = url.split(/[?#]/)[0].split('/').filter(Boolean);
  if (area !== SEGMENTS.teacher.area || more !== undefined) return undefined;
  const page = PAGES_AT[segment] as TeacherPage | undefined;
  return (page === 'student') === (id !== undefined) ? page : undefined;
}

/**
 * The general conversation of the teacher (7.4o, D-174): with the data of their groups, by the tools
 * of the area (7.4l, D-173); never kept in the account, only in this tab; and with the names of the
 * students hidden from the model. Provided by the route of the area, which only shows the mascot to
 * a teacher.
 */
export function provideTeacherMascotArea(): Provider {
  return { provide: MASCOT_AREA, useFactory: teacherMascotArea };
}

function teacherMascotArea(): MascotArea {
  const tutor = inject(TutorService);
  return {
    kept: signal(false).asReadonly(),
    storage: TEACHER_MASCOT_STORAGE,
    pageAt: teacherPageAt,
    // Never kept, the store always sends the turns of the tab; the page comes from `teacherPageAt`
    converse: ({ page, session, ...question }) =>
      tutor.converseAsTeacher({
        ...question,
        session: session as readonly SessionTurn[],
        ...(page ? { page: page as TeacherPage } : {}),
      }),
    goesWhereItIs,
    intro: $localize`:@@teacherMascot.intro:Pregúntame por tus grupos: quién necesita ayuda, cómo va un bloque o cómo trabaja un alumno. Los nombres de tus alumnos no salen de tu navegador.`,
    suggestions: [
      $localize`:@@teacherMascot.suggestion.stuck:¿Quién necesita ayuda ahora?`,
      $localize`:@@teacherMascot.suggestion.progress:¿Cómo va mi grupo por bloques?`,
      $localize`:@@teacherMascot.suggestion.groups:¿Qué grupos tengo?`,
    ],
    privacy: rosterPrivacy(),
    labels: TEACHER_TOOL_LABELS,
  };
}

/** Whether a page it offers is the one the teacher is on, as it opens: a button that does nothing. */
function goesWhereItIs(call: ToolRequest, page: string | undefined): boolean {
  return (
    page !== undefined &&
    call.name === TEACHER_TOOL.openTeacherPage.name &&
    call.arguments['to'] === page &&
    SOMEWHERE_IN_IT.every((argument) => call.arguments[argument] === undefined)
  );
}

/**
 * The names of the students of the teacher's classes, hidden from the model (D-174): read before
 * the first question and kept while the area is open. If they cannot be read, the question fails:
 * it would go with the names.
 */
function rosterPrivacy(): ModelPrivacy {
  const groups = inject(GroupService);
  const aliases = new StudentAliases(inject(LanguageService).locale);
  let roster: Promise<void> | null = null;
  const read = async () => {
    const classes = await groups.listClasses();
    const rosters = await Promise.all(
      classes.map((each) => groups.listRoster(each.schoolClass.id)),
    );
    aliases.learn(rosters.flat().map(({ student }) => student));
  };
  return {
    prepare: () => {
      roster ??= read().catch((error: unknown) => {
        // Read again with the next question
        roster = null;
        throw error;
      });
      return roster;
    },
    outgoingText: (text) => aliases.text(text),
    outgoingData: (value) => aliases.data(value),
    incoming: (value) => aliases.restore(value),
  };
}
