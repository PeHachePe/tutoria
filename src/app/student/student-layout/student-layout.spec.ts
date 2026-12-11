import { Component, computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { screen, waitFor, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { AuthStore } from '../../auth/auth-store';
import { provideSessionOf, restoreSession } from '../../auth/auth-testing';
import { TourRunner } from '../../core/guide/tour-runner';
import { AttemptService } from '../../data/attempt-service';
import type { AssignedGroup } from '../../data/exercise';
import { ExerciseService } from '../../data/exercise-service';
import { TutorService } from '../../data/tutor-service';
import { EXAM_MODE } from '../exam-mode/exam-mode';
import { provideMascotOpen } from '../floating-tutor/mascot-open';
import { RegisteredDataPage } from '../registered-data/registered-data-page';
import { SettingsStore } from '../settings/settings-store';
import { TutorStore } from '../workspace/tutor-store';
import { READING_PAGE_CLASS, StudentLayout, WIDE_PAGE_CLASS } from './student-layout';
import { provideStudentMascotArea } from '../floating-tutor/student-mascot-area';

@Component({ template: '<h1>Página</h1>' })
class Page {}

describe('StudentLayout', () => {
  /** The groups of the student in exam mode (7.4i2, D-150): none, unless a test switches one on. */
  const examGroups = signal<readonly AssignedGroup[]>([]);
  beforeEach(() => examGroups.set([]));

  /** The student of provideSessionOf('student') has seen the notice, unless a test says otherwise. */
  async function renderAt(url: string, { noticeSeen = true } = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideSessionOf(
          'student',
          noticeSeen ? { privacyNoticeSeenAt: '2026-09-01T08:00:00.000Z' } : {},
        ),
        // The guided help of the area: no exercises, and tours that end at once
        { provide: ExerciseService, useValue: { listAssigned: () => Promise.resolve([]) } },
        {
          provide: TourRunner,
          useValue: {
            run: () => Promise.resolve('closed'),
            showBeacons: () => Promise.resolve(),
            hideBeacons: () => undefined,
            beaconsShown: signal(false),
          },
        },
        // The general conversation of the mascot (7.4k, D-139), with nothing said yet
        TutorStore,
        provideStudentMascotArea(),
        provideMascotOpen(),
        { provide: AttemptService, useValue: {} },
        {
          provide: EXAM_MODE,
          useValue: {
            groups: examGroups,
            on: computed(() => examGroups().length > 0),
            check: () => undefined,
          },
        },
        { provide: TutorService, useValue: { conversation: () => Promise.resolve([]) } },
        provideRouter([
          { path: 'login', component: Page },
          {
            path: 'alumno',
            component: StudentLayout,
            children: [
              { path: '', component: Page },
              { path: 'ajustes', component: Page },
              { path: 'datos', component: RegisteredDataPage },
              { path: 'ejercicio/:id', component: Page },
            ],
          },
        ]),
      ],
    });
    await restoreSession();
    await RouterTestingHarness.create(url);
  }

  it('has a top bar with the main navigation, and the page inside the main landmark', async () => {
    await renderAt('/alumno');

    const nav = screen.getByRole('navigation', { name: 'Principal' });
    expect(within(nav).getByRole('link', { name: 'Ejercicios' }).ariaCurrent).toBe('page');
    expect(within(screen.getByRole('main')).getByRole('heading', { name: 'Página' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Saltar al contenido' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cambiar el tema' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cambiar el idioma ES' })).toBeTruthy();
  });

  it('does not mark Ejercicios on the other pages of the area', async () => {
    await renderAt('/alumno/ajustes');

    const link = within(screen.getByRole('navigation', { name: 'Principal' })).getByRole('link', {
      name: 'Ejercicios',
    });
    expect(link.ariaCurrent).toBeNull();
    expect(link.classList).not.toContain('underline');
  });

  it('keeps Ejercicios highlighted inside an exercise, without saying it is the current page', async () => {
    await renderAt('/alumno/ejercicio/exercise-3');

    const link = within(screen.getByRole('navigation', { name: 'Principal' })).getByRole('link', {
      name: 'Ejercicios',
    });
    expect(link.classList).toContain('underline');
    expect(link.ariaCurrent).toBeNull();
  });

  it('gives an exercise almost all the width of the window, and the other pages a reading width', async () => {
    await renderAt('/alumno/ejercicio/exercise-3');
    expect(screen.getByRole('main').classList).toContain(WIDE_PAGE_CLASS);

    await TestBed.inject(Router).navigateByUrl('/alumno');
    TestBed.tick();
    expect(screen.getByRole('main').classList).toContain(READING_PAGE_CLASS);
    expect(screen.getByRole('main').classList).not.toContain(WIDE_PAGE_CLASS);
  });

  it('puts settings and registered data in the user menu', async () => {
    await renderAt('/alumno');

    await userEvent.setup().click(screen.getByRole('button', { name: 'Menú de usuario' }));

    expect(screen.getByRole('menuitem', { name: /Ajustes/ }).getAttribute('href')).toBe(
      '/alumno/ajustes',
    );
    expect(screen.getByRole('menuitem', { name: /Datos registrados/ }).getAttribute('href')).toBe(
      '/alumno/datos',
    );
  });

  it('shows the notice on the registered data the first time, until the student accepts it', async () => {
    await renderAt('/alumno/ejercicio/exercise-3', { noticeSeen: false });

    const notice = await screen.findByRole('dialog', { name: 'Antes de empezar: tus datos' });
    expect(within(notice).getByRole('link', { name: 'Ver los detalles' })).toBeTruthy();
    expect(TestBed.inject(AuthStore).privacyNoticeSeen()).toBe(false);

    await userEvent.setup().click(within(notice).getByRole('button', { name: 'Entendido' }));

    expect(TestBed.inject(AuthStore).privacyNoticeSeen()).toBe(true);
  });

  it('closes the notice when the area is left, as when the session ends in another tab', async () => {
    await renderAt('/alumno', { noticeSeen: false });
    expect(await screen.findByRole('dialog', { name: 'Antes de empezar: tus datos' })).toBeTruthy();

    await TestBed.inject(Router).navigateByUrl('/login');

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('does not show the notice again once seen', async () => {
    await renderAt('/alumno');
    TestBed.tick();

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('does not cover the registered data with the notice: reading them counts as seen', async () => {
    await renderAt('/alumno/datos', { noticeSeen: false });
    TestBed.tick();

    expect(screen.getByRole('heading', { level: 1, name: 'Datos registrados' })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(TestBed.inject(AuthStore).privacyNoticeSeen()).toBe(true);
  });

  describe('the mascot of the area (7.4k, D-138)', () => {
    // Its setting is kept in this browser too
    beforeEach(() => localStorage.clear());

    function mascot(): HTMLElement | null {
      return screen.queryByRole('button', { name: 'Abrir el tutor' });
    }

    it('goes with the student through the area, leaving room at the end of the page', async () => {
      await renderAt('/alumno');

      expect(mascot()).toBeTruthy();
      expect(screen.getByRole('main').classList).toContain('pb-24');
    });

    it('is not in an exercise, which has the tutor of its own', async () => {
      await renderAt('/alumno/ejercicio/exercise-3');

      expect(mascot()).toBeNull();
      expect(screen.getByRole('main').classList).not.toContain('pb-24');
    });

    it('comes back from an exercise open or folded, as it was (7.4k3)', async () => {
      await renderAt('/alumno');
      await userEvent.click(mascot()!);
      expect(screen.getByRole('region', { name: 'Tutor' })).toBeTruthy();

      const router = TestBed.inject(Router);
      await router.navigateByUrl('/alumno/ejercicio/exercise-3');
      TestBed.tick();
      expect(screen.queryByRole('region', { name: 'Tutor' })).toBeNull();
      await router.navigateByUrl('/alumno');
      TestBed.tick();

      const panel = screen.getByRole('region', { name: 'Tutor' });
      expect(within(panel).getByText('Conversación general')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Cerrar el tutor' }).ariaExpanded).toBe('true');
    });

    it('goes during an exam, and the area says why instead (7.4i2, D-150)', async () => {
      await renderAt('/alumno');
      expect(mascot()).toBeTruthy();
      expect(screen.queryByRole('status')).toBeNull();

      examGroups.set([
        {
          id: 'web',
          name: '1.º DAW A',
          label: null,
          subject: { id: 's', name: 'Desarrollo web', sourceLocale: 'es', translations: {} },
          schoolYear: '2026/27',
        },
      ]);
      TestBed.tick();

      expect(mascot()).toBeNull();
      expect(screen.getByRole('main').classList).not.toContain('pb-24');
      expect(screen.getByRole('status').textContent).toContain('Modo examen: tutor apagado.');
    });

    it('leaves the notice of an exam to the exercise, which says it over its code', async () => {
      examGroups.set([
        {
          id: 'web',
          name: '1.º DAW A',
          label: null,
          subject: { id: 's', name: 'Desarrollo web', sourceLocale: 'es', translations: {} },
          schoolYear: '2026/27',
        },
      ]);
      await renderAt('/alumno/ejercicio/exercise-3');

      expect(screen.queryByText(/Modo examen/)).toBeNull();
    });

    it('goes, with its room, when the student hides it', async () => {
      await renderAt('/alumno/ajustes');
      expect(mascot()).toBeTruthy();

      TestBed.inject(SettingsStore).setMascotEverywhere(false);
      TestBed.tick();

      expect(mascot()).toBeNull();
      expect(screen.getByRole('main').classList).not.toContain('pb-24');
    });
  });
});
