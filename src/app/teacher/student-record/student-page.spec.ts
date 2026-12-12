import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { DataError } from '../../data/data-error';
import { schoolYearOf } from '../../data/school-year';
import { StatsService, type StudentRecord } from '../../data/stats-service';
import { LOADING_INDICATOR_DELAY_MS } from '../../shared/skeleton/loading-skeleton';
import { StudentPage } from './student-page';
import {
  recordAttempt,
  recordBlockOf,
  recordExercise,
  recordGroup,
  studentRecord,
} from '../../data/student-record-testing';

const YEAR = schoolYearOf(new Date());
const PAGE = '/docente/alumnos/u-hugo';

/** Two blocks started with fewer hints in the second, and one not started. */
function basicGroup(changes: Parameters<typeof recordGroup>[0] = {}) {
  return recordGroup({
    id: 'g1',
    schoolYear: YEAR,
    lastAt: '2026-11-03T09:09:00.000Z',
    blocks: [
      recordBlockOf(
        'Tema 1',
        [
          recordExercise('Tabla', recordAttempt('a1', { hints: 2, stuck: true })),
          recordExercise('Pares', recordAttempt('a2', { hints: 2 })),
        ],
        1,
      ),
      recordBlockOf(
        'Tema 2',
        [recordExercise('Suma', recordAttempt('a3', { hints: 1, status: 'tests_failed' }))],
        2,
      ),
      recordBlockOf('Tema 3', [recordExercise('Vocales', null)], 3),
    ],
    ...changes,
  });
}

const WEB = recordGroup({
  id: 'g2',
  schoolYear: YEAR,
  subject: { id: 's2', name: 'Desarrollo web', sourceLocale: 'es', translations: {} },
  lastAt: '2026-11-20T09:00:00.000Z',
  blocks: [recordBlockOf('Web 1', [recordExercise('Botón', null)])],
});

function text(element: Element | null): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

describe('StudentPage', () => {
  let record: (studentId: string) => Promise<StudentRecord>;
  let harness: RouterTestingHarness;

  beforeEach(() => {
    record = () => Promise.resolve(studentRecord([basicGroup()]));
  });

  afterEach(() => document.body.replaceChildren());

  async function renderPage(url = PAGE, wait = true): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [
            { path: 'docente/alumnos/:studentId', component: StudentPage },
            { path: '**', children: [] },
          ],
          withComponentInputBinding(),
        ),
        { provide: StatsService, useValue: { studentRecord: (id: string) => record(id) } },
      ],
    });
    harness = await RouterTestingHarness.create(url);
    if (wait) await settle();
  }

  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve) => setTimeout(resolve));
      await harness.fixture.whenStable();
    }
  }

  describe('header', () => {
    it('says who the student is, the subject, the group and the latest activity in it', async () => {
      await renderPage();

      expect(text(screen.getByRole('heading', { level: 1 }))).toBe('Hugo Sánchez');
      expect(document.title).toBe('Hugo Sánchez · Ficha · TutorIA');
      expect(screen.getByText('Programación básica')).toBeTruthy();
      expect(screen.getByText('1.º DAW A')).toBeTruthy();
      expect(screen.getByText(/^Última actividad: 3 nov, \d\d:09$/)).toBeTruthy();
    });

    it('goes back to the history of the group shown', async () => {
      await renderPage();

      expect(screen.getByRole('link', { name: /Volver al histórico/ }).getAttribute('href')).toBe(
        '/docente/historico?grupo=g1',
      );
    });

    it('opened from the live panel, goes back to it, with its block and its filter', async () => {
      await renderPage('/docente/alumnos/u-hugo?grupo=g1&bloque=b2&filtro=ayuda&desde=en-vivo');

      expect(screen.queryByRole('link', { name: /Volver al histórico/ })).toBeNull();
      expect(screen.getByRole('link', { name: /Volver a la sesión/ }).getAttribute('href')).toBe(
        '/docente/en-vivo?grupo=g1&bloque=b2&filtro=ayuda',
      );
    });

    it('asks for the student of the URL', async () => {
      const asked: string[] = [];
      record = (id) => {
        asked.push(id);
        return Promise.resolve(studentRecord([basicGroup()]));
      };

      await renderPage();

      expect(asked).toEqual(['u-hugo']);
    });

    it('names a split of the class by its label, and marks a subject in another language', async () => {
      record = () =>
        Promise.resolve(
          studentRecord([
            basicGroup({
              label: 'Desdoble inglés',
              subject: { id: 's3', name: 'Programming', sourceLocale: 'en', translations: {} },
            }),
          ]),
        );

      await renderPage();

      expect(screen.getByText('1.º DAW A · Desdoble inglés')).toBeTruthy();
      expect(screen.getByText('Programming').getAttribute('lang')).toBe('en');
    });
  });

  describe('the group shown', () => {
    beforeEach(() => {
      record = () => Promise.resolve(studentRecord([basicGroup(), WEB]));
    });

    it('is the one of this year with the latest activity without a group in the URL', async () => {
      await renderPage();

      expect(screen.getByText('Desarrollo web')).toBeTruthy();
    });

    it('is the one of the URL, and the picker changes it', async () => {
      await renderPage(`${PAGE}?grupo=g1`);
      expect(screen.getByRole('table', { name: /Ejercicios de cada bloque/ })).toBeTruthy();
      expect(text(screen.getByRole('combobox', { name: 'Grupo' }))).toContain(
        '1.º DAW A · Programación básica',
      );

      await userEvent.click(screen.getByRole('combobox', { name: 'Grupo' }));
      await userEvent.click(
        await screen.findByRole('option', { name: '1.º DAW A · Desarrollo web' }),
      );
      await settle();

      expect(TestBed.inject(Router).url).toBe(`${PAGE}?grupo=g2`);
    });

    it('falls back to the first one when none of this year has activity', async () => {
      record = () =>
        Promise.resolve(studentRecord([basicGroup({ lastAt: null }), { ...WEB, lastAt: null }]));

      await renderPage();

      expect(screen.getByText('Programación básica')).toBeTruthy();
    });
  });

  describe('sections', () => {
    it('shows the progress, the evolution with its sentence, what stands out and every block', async () => {
      await renderPage();

      expect(screen.getByText('2 de 4 ejercicios superados')).toBeTruthy();
      expect(
        screen.getByText(
          'Sus pistas bajan de 2,0 a 1,0 por ejercicio: recurre cada vez menos a la ayuda.',
        ),
      ).toBeTruthy();
      expect(
        within(
          screen.getByRole('list', { name: 'Sus pistas por ejercicio, bloque a bloque' }),
        ).getAllByRole('listitem'),
      ).toHaveLength(2);
      expect(text(screen.getByText(/^Se atascó en una prueba en/).closest('p'))).toBe(
        'Se atascó en una prueba en 1 ejercicio: Tabla',
      );
      expect(screen.getByRole('table', { name: /Ejercicios de cada bloque/ })).toBeTruthy();
    });

    it('reads a rising and a steady series', async () => {
      const series = (first: number, last: number) =>
        studentRecord([
          basicGroup({
            blocks: [
              recordBlockOf('Tema 1', [recordExercise('a', recordAttempt('a', { hints: first }))]),
              recordBlockOf('Tema 2', [recordExercise('b', recordAttempt('b', { hints: last }))]),
            ],
          }),
        ]);
      record = () => Promise.resolve(series(0, 2));
      await renderPage();
      expect(
        screen.getByText(
          'Sus pistas suben de 0,0 a 2,0 por ejercicio: en los últimos bloques pide más ayuda.',
        ),
      ).toBeTruthy();

      record = () => Promise.resolve(series(1, 1));
      await harness.navigateByUrl('/docente/alumnos/u-other');
      await settle();
      expect(
        screen.getByText('Pide las mismas pistas que al principio: unas 1,0 por ejercicio.'),
      ).toBeTruthy();
    });

    it('has no evolution to compare with a single block started', async () => {
      record = () =>
        Promise.resolve(
          studentRecord([basicGroup({ blocks: [recordBlockOf('Tema 1', [recordExercise('a')])] })]),
        );

      await renderPage();

      expect(
        screen.getByText('Aún no hay evolución que comparar: solo ha trabajado un bloque.'),
      ).toBeTruthy();
      expect(screen.queryByRole('list', { name: /Sus pistas por ejercicio/ })).toBeNull();
    });
  });

  describe('states', () => {
    it('says when the student has started nothing in the group', async () => {
      record = () =>
        Promise.resolve(
          studentRecord([
            basicGroup({ blocks: [recordBlockOf('Tema 1', [recordExercise('a', null)])] }),
          ]),
        );

      await renderPage();

      expect(screen.getByText('Aún no ha empezado ningún ejercicio de este grupo')).toBeTruthy();
      expect(screen.queryByRole('heading', { name: 'Evolución' })).toBeNull();
      expect(screen.getByRole('table', { name: /Ejercicios de cada bloque/ })).toBeTruthy();
    });

    it('says when the student is in no group', async () => {
      record = () => Promise.resolve(studentRecord([]));

      await renderPage();

      expect(screen.getByText('No está matriculado en ningún grupo')).toBeTruthy();
      expect(screen.getByRole('link', { name: /Volver al histórico/ }).getAttribute('href')).toBe(
        '/docente/historico',
      );
    });

    it('says when the student is not found', async () => {
      record = () => Promise.reject(new DataError('not_found'));

      await renderPage();

      expect(text(screen.getByRole('heading', { level: 1 }))).toBe('Ficha del alumno');
      expect(screen.getByText('No encontramos a este alumno')).toBeTruthy();
    });

    it('shows an error with «Reintentar», which reads again', async () => {
      let calls = 0;
      record = () =>
        ++calls === 1
          ? Promise.reject(new DataError('network'))
          : Promise.resolve(studentRecord([basicGroup()]));

      await renderPage();
      await userEvent.click(screen.getByRole('button', { name: /Reintentar/ }));
      await settle();

      expect(text(screen.getByRole('heading', { level: 1 }))).toBe('Hugo Sánchez');
    });

    it('shows the skeletons while it loads, and does not set the title if left before', async () => {
      let resolve!: (value: StudentRecord) => void;
      record = () => new Promise((done) => (resolve = done));

      await renderPage(PAGE, false);
      await new Promise((done) => setTimeout(done, LOADING_INDICATOR_DELAY_MS + 50));
      harness.fixture.detectChanges();

      expect(document.querySelector('[aria-busy="true"]')).toBeTruthy();
      expect(text(screen.getByRole('status'))).toBe('Cargando la ficha…');
      const pending = resolve;
      record = () => Promise.resolve(studentRecord([basicGroup()]));
      await TestBed.inject(Router).navigateByUrl('/docente/alumnos/u-other');
      await settle();
      pending({ ...studentRecord([basicGroup()]), student: { id: 'u-hugo', name: 'Otra' } });
      await settle();

      expect(document.title).toBe('Hugo Sánchez · Ficha · TutorIA');
    });
  });
});
