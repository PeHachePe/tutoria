import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { SEGMENTS } from '../core/app-paths';
import { provideFormFieldDefaults } from '../core/form-field-defaults';
import { provideAppTools } from '../core/tools/app-tool';
import { MASCOT_ACCESSORIES } from '../shared/mascot/mascot-accessories';
import { CatalogPage } from './catalog/catalog-page';
import { provideExamMode } from './exam-mode/exam-mode';
import { provideMascotOpen } from './floating-tutor/mascot-open';
import { provideStudentMascotArea } from './floating-tutor/student-mascot-area';
import { RegisteredDataPage } from './registered-data/registered-data-page';
import { SettingsPage } from './settings/settings-page';
import { SettingsStore } from './settings/settings-store';
import { StudentLayout } from './student-layout/student-layout';
import { selfTools } from './tools/self-tools';
import { studentTools } from './tools/student-tools';
import { TutorSpeaker } from './workspace/tutor-speaker';
import { TutorStore } from './workspace/tutor-store';

/** Student area (2.2), loaded lazily by app.routes.ts once the role guard lets the user in. */
export const studentRoutes: Routes = [
  {
    path: '',
    component: StudentLayout,
    // Material defaults of the area, not in app.config.ts (D-021)
    providers: [
      provideFormFieldDefaults(),
      // The tools of the area, for our tutor and for the agents of the browser (2.5e, D-051)
      provideAppTools(() => [...studentTools(), ...selfTools()]),
      // The general conversation of the mascot, outside the exercises, and its voice (7.4k, D-139):
      // the workspace provides its own, which hide these inside it
      TutorStore,
      TutorSpeaker,
      // What that conversation is in this area: the student's, with its texts and settings (7.4o)
      provideStudentMascotArea(),
      // Whether the one mascot is open, the same in an exercise and out of it (7.4k3, D-146)
      provideMascotOpen(),
      // Whether an exam switched every tutor of the student off (7.4i2, D-150)
      provideExamMode(),
      // Every mascot of the area wears what the student chose in the settings (1.9)
      {
        provide: MASCOT_ACCESSORIES,
        useFactory: () => {
          const settings = inject(SettingsStore);
          return {
            headset: settings.mascotHeadset,
            bowTie: settings.mascotBowTie,
            boneCursor: settings.mascotBoneCursor,
          };
        },
      },
    ],
    children: [
      {
        path: '',
        title: $localize`:@@route.catalog.title:Ejercicios`,
        component: CatalogPage,
      },
      {
        path: `${SEGMENTS.student.exercise}/:id`,
        // Generic until the exercise loads: then the page names the tab after it
        title: $localize`:@@route.exercise.title:Ejercicio`,
        // A chunk of its own, with its stores (workspace.routes.ts)
        loadChildren: () =>
          import('./workspace/workspace.routes').then((module) => module.workspaceRoutes),
      },
      {
        path: SEGMENTS.student.settings,
        title: $localize`:@@route.settings.title:Ajustes`,
        component: SettingsPage,
      },
      {
        path: SEGMENTS.student.data,
        title: $localize`:@@route.myData.title:Datos registrados`,
        component: RegisteredDataPage,
      },
    ],
  },
];
