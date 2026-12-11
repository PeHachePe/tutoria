import { inject, type Provider } from '@angular/core';

import { TutorService } from '../../data/tutor-service';
import type { ToolRequest } from '../../data/tutor';
import { type StudentPage, TUTOR_TOOL } from '../../data/tutor/tutor-tools';
import { MASCOT_AREA, type MascotArea } from '../../mascot/mascot-area';
import { SettingsStore } from '../settings/settings-store';
import { studentPageAt } from '../tools/student-tools';

/** Where the student's conversation of this session is kept in the tab, apart from the teacher's. */
export const STUDENT_MASCOT_STORAGE = 'student';

/** What the general conversation suggests (7.4k): its data, an exercise and a doubt of syntax. */
const SUGGESTIONS = [
  $localize`:@@tutor.general.suggestion.left:¿Qué me queda por hacer?`,
  $localize`:@@tutor.general.suggestion.loops:Practicar bucles`,
  $localize`:@@tutor.general.suggestion.for:¿Cómo se escribe un bucle for?`,
];

/**
 * The general conversation of the student (7.4k, D-138): with their exercises, the app and doubts of
 * JavaScript; kept in their account unless they chose not to (D-140); and a welcome, the first time.
 */
export function provideStudentMascotArea(): Provider {
  return { provide: MASCOT_AREA, useFactory: studentMascotArea };
}

function studentMascotArea(): MascotArea {
  const settings = inject(SettingsStore);
  const tutor = inject(TutorService);
  return {
    kept: settings.mascotHistory,
    storage: STUDENT_MASCOT_STORAGE,
    pageAt: studentPageAt,
    // The page comes from `studentPageAt`: one of the student's
    converse: ({ page, ...question }) =>
      tutor.converse({ ...question, ...(page ? { page: page as StudentPage } : {}) }),
    goesWhereItIs,
    intro: $localize`:@@tutor.general.intro:Pregúntame por tus ejercicios, por la app o por una duda de JavaScript. Esta conversación solo la ves tú.`,
    suggestions: SUGGESTIONS,
    welcome: {
      text: $localize`:@@mascot.welcome:¿Te ayudo a elegir ejercicio?`,
      seen: settings.mascotWelcomeSeen,
      markSeen: () => settings.setMascotWelcomeSeen(),
    },
  };
}

/**
 * Whether an action only goes to the page the student is already on (7.4k2, D-143): a button that
 * would do nothing. To the catalog with a subject, it still changes the tab.
 */
function goesWhereItIs(call: ToolRequest, page: string | undefined): boolean {
  return (
    page !== undefined &&
    call.name === TUTOR_TOOL.navigate.name &&
    call.arguments['to'] === page &&
    call.arguments['subject'] === undefined
  );
}
