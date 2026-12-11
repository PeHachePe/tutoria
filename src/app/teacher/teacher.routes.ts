import { Routes } from '@angular/router';

import { APP_PATHS, SEGMENTS } from '../core/app-paths';
import { provideFormFieldDefaults } from '../core/form-field-defaults';
import { STAFF_GUIDE } from '../core/guide/staff-guide-token';
import { provideLocalizedPaginator } from '../core/i18n/localized-paginator-intl';
import { provideAppTools } from '../core/tools/app-tool';
import { unsavedChangesGuard } from '../core/unsaved-changes-guard';
import {
  AttemptDetailPage,
  DETAIL_FROM_HISTORY,
  DETAIL_FROM_STUDENT,
} from './attempt-detail/attempt-detail-page';
import { BlocksPage } from './blocks/blocks-page';
import { ExerciseBankPage } from './exercises/exercise-bank-page';
import { ExerciseFormPage } from './exercises/exercise-form-page';
import { GroupsPage } from './groups/groups-page';
import { HistoryPage } from './history/history-page';
import { LivePage } from './live/live-page';
import { LiveStore } from './live/live-store';
import { teacherTools } from './tools/teacher-area-tools';
import { provideTeacherMascotArea } from './mascot/teacher-mascot-area';
import { TeacherLayout } from './teacher-layout/teacher-layout';
import { TutorStore } from '../student/workspace/tutor-store';
import { staffGuide } from '../admin/admin-guide/staff-guide';

/** Teacher area (2.2), also open to the admin. Loaded lazily by app.routes.ts. */
export const teacherRoutes: Routes = [
  {
    path: '',
    component: TeacherLayout,
    // Material defaults of the area, not in app.config.ts (D-021)
    providers: [
      provideFormFieldDefaults(),
      provideLocalizedPaginator(),
      // The guided help of the staff, by role (2.12, D-093)
      { provide: STAFF_GUIDE, useValue: staffGuide },
      // What its pages show, for the agents of the browser and the mascot (7.4l, D-173)
      provideAppTools(teacherTools),
      // The general conversation of the teacher's mascot (7.4o, D-174): only a teacher sees it
      TutorStore,
      provideTeacherMascotArea(),
    ],
    children: [
      { path: '', pathMatch: 'full', redirectTo: SEGMENTS.teacher.live },
      {
        path: SEGMENTS.teacher.live,
        // Shared by the panel and the attempt detail (4.5): the detail hears the block live
        providers: [LiveStore],
        children: [
          {
            path: '',
            title: $localize`:@@route.live.title:Sesión en vivo`,
            component: LivePage,
          },
          {
            path: ':attemptId',
            title: $localize`:@@route.attempt.title:Detalle del intento`,
            component: AttemptDetailPage,
          },
        ],
      },
      {
        path: SEGMENTS.teacher.history,
        children: [
          {
            path: '',
            title: $localize`:@@route.history.title:Histórico`,
            component: HistoryPage,
          },
          {
            // The detail of an attempt of the history (7.4d), with its own store: it goes back here
            path: ':attemptId',
            title: $localize`:@@route.attempt.title:Detalle del intento`,
            component: AttemptDetailPage,
            providers: [LiveStore],
            data: { from: DETAIL_FROM_HISTORY },
          },
        ],
      },
      {
        // The page of a student (7.4j), lazy: it is reached from a name, not from the menu
        path: SEGMENTS.teacher.students,
        children: [
          { path: '', pathMatch: 'full', redirectTo: APP_PATHS.teacher.history },
          {
            path: ':studentId',
            title: $localize`:@@route.student.title:Ficha del alumno`,
            loadComponent: () => import('./student-record/student-page').then((m) => m.StudentPage),
          },
          {
            // The detail of one of their attempts, with its own store: it goes back to the page
            path: ':studentId/:attemptId',
            title: $localize`:@@route.attempt.title:Detalle del intento`,
            component: AttemptDetailPage,
            providers: [LiveStore],
            data: { from: DETAIL_FROM_STUDENT },
          },
        ],
      },
      {
        path: SEGMENTS.teacher.exercises,
        children: [
          {
            path: '',
            title: $localize`:@@route.exercises.title:Ejercicios`,
            component: ExerciseBankPage,
          },
          {
            path: SEGMENTS.teacher.newExercise,
            title: $localize`:@@route.newExercise.title:Nuevo ejercicio`,
            component: ExerciseFormPage,
            canDeactivate: [unsavedChangesGuard],
          },
          {
            path: ':exerciseId',
            title: $localize`:@@route.exercise.title:Ejercicio`,
            component: ExerciseFormPage,
            canDeactivate: [unsavedChangesGuard],
          },
        ],
      },
      {
        path: SEGMENTS.teacher.blocks,
        title: $localize`:@@route.blocks.title:Bloques`,
        component: BlocksPage,
      },
      {
        path: SEGMENTS.teacher.groups,
        title: $localize`:@@route.groups.title:Grupos`,
        component: GroupsPage,
      },
    ],
  },
];
