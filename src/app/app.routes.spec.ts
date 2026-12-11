import { signal } from '@angular/core';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { provideRouter, Router, TitleStrategy, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { screen } from '@testing-library/angular';

import { adminRoutes } from './admin/admin.routes';
import { routes } from './app.routes';
import { provideSessionOf, restoreSession } from './auth/auth-testing';
import { TourRunner } from './core/guide/tour-runner';
import { AppTitleStrategy } from './core/app-title-strategy';
import { provideFormFieldDefaults } from './core/form-field-defaults';
import { provideLocalizedPaginator } from './core/i18n/localized-paginator-intl';
import { AdminService } from './data/admin-service';
import { GroupService } from './data/group-service';
import { AttemptService } from './data/attempt-service';
import { BlockService } from './data/block-service';
import { CodeRunnerService } from './data/code-runner-service';
import { EventService } from './data/event-service';
import { DataError } from './data/data-error';
import { ExerciseService } from './data/exercise-service';
import { LiveService } from './data/live-service';
import { StatsService } from './data/stats-service';
import { TutorService } from './data/tutor-service';
import type { AppUser, Role } from './data/user';
import { studentRoutes } from './student/student.routes';
import { teacherRoutes } from './teacher/teacher.routes';

const NOTICE_SEEN_AT = '2026-09-01T08:00:00.000Z';

describe('app routes', () => {
  async function visit(role: Role | null, url: string, changes: Partial<AppUser> = {}) {
    TestBed.configureTestingModule({
      // jsdom has no viewport: the deferred editor of the workspace stays as its placeholder
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [
        // Nor is the guided help: its welcome would start driver.js after the test has ended
        {
          provide: TourRunner,
          useValue: {
            run: () => Promise.resolve('closed'),
            showBeacons: () => Promise.resolve(),
            hideBeacons: () => undefined,
            beaconsShown: signal(false),
          },
        },
        // The data notice of the student area is not under test: open after render, it would race
        // the assertions and hide the page behind its dialog on a slow machine
        provideSessionOf(role, { privacyNoticeSeenAt: NOTICE_SEEN_AT, ...changes }),
        provideRouter(routes, withComponentInputBinding()),
        { provide: TitleStrategy, useExisting: AppTitleStrategy },
        {
          provide: ExerciseService,
          useValue: {
            listAssigned: () => Promise.resolve([]),
            getDetail: () => Promise.reject(new DataError('not_found')),
          },
        },
        {
          provide: AttemptService,
          useValue: { openOrCreate: () => Promise.reject(new DataError('not_found')) },
        },
        { provide: CodeRunnerService, useValue: {} },
        { provide: EventService, useValue: {} },
        {
          provide: TutorService,
          useValue: {
            // No exam: the area keeps its tutors (7.4i2, D-150)
            examGroups: () => Promise.resolve([]),
            watchExamGroups: () => () => undefined,
          },
        },
        {
          provide: LiveService,
          useValue: { listGroups: () => Promise.resolve([]), watch: () => () => undefined },
        },
        { provide: BlockService, useValue: { listGroups: () => Promise.resolve([]) } },
        {
          provide: StatsService,
          useValue: { studentRecord: () => Promise.reject(new DataError('not_found')) },
        },
        {
          provide: AdminService,
          // The administration's guided help reads the reports of the tutor (7.4g1)
          useValue: {
            listUsers: () => Promise.resolve([]),
            listTutorReports: () => Promise.resolve([]),
          },
        },
        {
          provide: GroupService,
          useValue: {
            listGroups: () => Promise.resolve([]),
            listTeachers: () => Promise.resolve([]),
          },
        },
      ],
    });
    await restoreSession();
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    return TestBed.inject(Router).url;
  }

  it('opens the login without a session', async () => {
    expect(await visit(null, '/')).toBe('/login');
    expect(screen.getByRole('heading', { level: 1, name: 'Acceso' })).toBeTruthy();
    expect(document.title).toBe('Acceso · TutorIA');
  });

  it.each<[Role, string, string]>([
    ['student', '/alumno', 'Ejercicios'],
    ['teacher', '/docente/en-vivo', 'Sesión en vivo'],
    ['admin', '/admin/usuarios', 'Usuarios'],
  ])('lands a %s in the shell of their role, on %s', async (role, home, heading) => {
    expect(await visit(role, '/')).toBe(home);
    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeTruthy();
  });

  it.each<[Role, string, string, string]>([
    ['student', '/alumno', 'Ejercicios', 'Ejercicios · TutorIA'],
    ['student', '/alumno/ejercicio/abc', 'Ejercicio', 'Ejercicio · TutorIA'],
    ['student', '/alumno/ajustes', 'Ajustes', 'Ajustes · TutorIA'],
    ['student', '/alumno/datos', 'Datos registrados', 'Datos registrados · TutorIA'],
    ['teacher', '/docente', 'Sesión en vivo', 'Sesión en vivo · TutorIA'],
    ['teacher', '/docente/en-vivo/abc', 'Detalle del intento', 'Detalle del intento · TutorIA'],
    ['teacher', '/docente/historico', 'Histórico', 'Histórico · TutorIA'],
    ['teacher', '/docente/alumnos', 'Histórico', 'Histórico · TutorIA'],
    ['teacher', '/docente/alumnos/abc', 'Ficha del alumno', 'Ficha del alumno · TutorIA'],
    ['teacher', '/docente/alumnos/abc/def', 'Detalle del intento', 'Detalle del intento · TutorIA'],
    ['teacher', '/docente/ejercicios', 'Ejercicios', 'Ejercicios · TutorIA'],
    ['teacher', '/docente/ejercicios/nuevo', 'Nuevo ejercicio', 'Nuevo ejercicio · TutorIA'],
    ['teacher', '/docente/grupos', 'Grupos y matrícula', 'Grupos · TutorIA'],
    ['admin', '/docente/grupos', 'Grupos y matrícula', 'Grupos · TutorIA'],
    ['admin', '/admin', 'Usuarios', 'Usuarios · TutorIA'],
    ['admin', '/admin/sistema', 'Ajustes del sistema', 'Sistema · TutorIA'],
  ])('as %s, %s shows "%s" with its tab title', async (role, url, heading, title) => {
    await visit(role, url);

    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeTruthy();
    expect(document.title).toBe(title);
  });

  it('opens the page of the first password, outside the areas, with a password given (7.4i3)', async () => {
    expect(await visit('teacher', '/', { mustChangePassword: true })).toBe(
      '/contrasena-nueva?redirect=%2Fdocente%2Fen-vivo',
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Elige tu contraseña' })).toBeTruthy();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(document.title).toBe('Elige tu contraseña · TutorIA');
  });

  it.each<[Role, string]>([
    ['student', '/docente/en-vivo'],
    ['teacher', '/admin/usuarios'],
    ['teacher', '/alumno'],
    ['student', '/no-existe'],
  ])('shows the not found page to a %s at %s', async (role, url) => {
    expect(await visit(role, url)).toBe(url);
    expect(screen.getByRole('heading', { level: 1, name: 'Página no encontrada' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ir a mi inicio' }).getAttribute('href')).toBe('/');
    expect(document.title).toBe('Página no encontrada · TutorIA');
  });

  // The Material defaults live in each lazy area, not in app.config.ts, to keep them out of the
  // initial bundle (D-021): an area that forgets them would show filled fields or English texts.
  it.each([
    ['student', studentRoutes],
    ['teacher', teacherRoutes],
    ['admin', adminRoutes],
  ])('the %s area brings the outlined form fields', (_, areaRoutes) => {
    expect(areaRoutes[0].providers).toContainEqual(provideFormFieldDefaults());
  });

  it.each([
    ['teacher', teacherRoutes],
    ['admin', adminRoutes],
  ])('the %s area shows its paginators in the language of the interface', (_, areaRoutes) => {
    expect(areaRoutes[0].providers).toContainEqual(provideLocalizedPaginator());
  });
});
