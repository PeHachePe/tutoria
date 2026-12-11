import type { ToolRequest } from '../../data/tutor';
import { ASSIGN_EXERCISE, TEACHER_TOOL, type TeacherPage } from '../../data/tutor/teacher-tools';
import type { ToolLabels } from '../../mascot/mascot-area';

/** What the mascot of the teacher looked up, as in «Ha consultado quién necesita ayuda» (7.4o). */
const QUERIES: Readonly<Record<string, string>> = {
  [TEACHER_TOOL.getTeacherGroups.name]: $localize`:@@teacherMascot.query.groups:tus grupos`,
  [TEACHER_TOOL.getStuckStudents.name]:
    $localize`:@@teacherMascot.query.stuck:quién necesita ayuda`,
  [TEACHER_TOOL.getBlockProgress.name]: $localize`:@@teacherMascot.query.progress:cómo va el grupo`,
  [TEACHER_TOOL.getStudentSummary.name]:
    $localize`:@@teacherMascot.query.student:la ficha de un alumno`,
};

/** The pages it opens, with the icon of their entry of the menu. */
const PAGES: Readonly<
  Record<Exclude<TeacherPage, 'student'>, { readonly icon: string; readonly name: string }>
> = {
  live: { icon: 'sensors', name: $localize`:@@nav.live:En vivo` },
  history: { icon: 'insights', name: $localize`:@@nav.history:Histórico` },
  exercises: { icon: 'assignment', name: $localize`:@@nav.exercises:Ejercicios` },
  blocks: { icon: 'view_agenda', name: $localize`:@@nav.blocks:Bloques` },
  groups: { icon: 'groups', name: $localize`:@@nav.groups:Grupos` },
};

/**
 * How the chat says the tools of the teacher's area (7.4o, D-173): its queries, the buttons that
 * take the teacher to a page and the one of assigning, which opens the confirmation of Bloques. The
 * names in them are the real ones: the model's aliases were put back before (D-174).
 */
export const TEACHER_TOOL_LABELS: ToolLabels = {
  query: (name) => QUERIES[name],
  button: (call) => {
    if (call.name === ASSIGN_EXERCISE.name) {
      return {
        icon: 'playlist_add',
        text: $localize`:@@teacherMascot.assign:Asignar «${text(call, 'exercise')}:ejercicio:» a «${text(call, 'block')}:bloque:»`,
      };
    }
    return call.name === TEACHER_TOOL.openTeacherPage.name ? pageButton(call) : undefined;
  },
  // As the student's: a page, the button it was, now with its tick
  done: (call, result) => {
    if (call.name === ASSIGN_EXERCISE.name) {
      return (result as { readonly assigned?: boolean } | undefined)?.assigned
        ? $localize`:@@teacherMascot.assigned:«${text(call, 'exercise')}:ejercicio:» asignado a «${text(call, 'block')}:bloque:»`
        : $localize`:@@teacherMascot.notAssigned:Sin asignar: no ha cambiado nada`;
    }
    return call.name === TEACHER_TOOL.openTeacherPage.name ? pageButton(call).text : undefined;
  },
};

/** «Abrir la ficha de Aya Benali», «Abrir En vivo de 1.º DAW A», «Abrir el detalle del intento». */
function pageButton(call: ToolRequest): { readonly icon: string; readonly text: string } {
  const to = call.arguments['to'] as TeacherPage;
  const attempt = call.arguments['attempt'] !== undefined;
  if (to === 'student') {
    const student = text(call, 'student');
    return attempt
      ? {
          icon: 'visibility',
          text: $localize`:@@teacherMascot.open.studentAttempt:Abrir el intento de ${student}:alumno:`,
        }
      : {
          icon: 'person',
          text: $localize`:@@teacherMascot.open.student:Abrir la ficha de ${student}:alumno:`,
        };
  }
  if (to === 'live' && attempt) {
    return {
      icon: 'visibility',
      text: $localize`:@@teacherMascot.open.attempt:Abrir el detalle del intento`,
    };
  }
  const page = PAGES[to];
  const group = call.arguments['group'];
  return {
    icon: page.icon,
    text:
      typeof group === 'string'
        ? $localize`:@@teacherMascot.open.pageOfGroup:Abrir ${page.name}:pagina: de ${group}:grupo:`
        : $localize`:@@teacherMascot.open.page:Abrir ${page.name}:pagina:`,
  };
}

function text(call: ToolRequest, argument: string): string {
  const value = call.arguments[argument];
  return typeof value === 'string' ? value : '';
}
