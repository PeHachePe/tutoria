import { MatSnackBar } from '@angular/material/snack-bar';
import { Title } from '@angular/platform-browser';
import { provideRouter, Router, TitleStrategy } from '@angular/router';
import { DeferBlockBehavior, DeferBlockState, TestBed } from '@angular/core/testing';
import { EditorView } from '@codemirror/view';
import { screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { TEACHER_PARAMS } from '../../core/app-paths';
import { AppTitleStrategy } from '../../core/app-title-strategy';
import { PageReloader } from '../../core/page-reloader';
import { DataError } from '../../data/data-error';
import { LiveService } from '../../data/live-service';
import { testEvents as e } from '../../data/process-event-testing';
import { GroupService } from '../../data/group-service';
import { LiveStore } from '../live/live-store';
import {
  ago,
  BLOCK_EXERCISES,
  FakeLiveService,
  GROUP_EXERCISES,
  NOW,
  OTHER_BLOCK_EXERCISES,
  testAttempt,
  testDetail,
  testInteraction,
  testSnapshot,
} from '../live/live-testing';
import { AttemptDetailPage, DETAIL_FROM_HISTORY, DETAIL_FROM_STUDENT } from './attempt-detail-page';

function text(element: Element | null): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

/** Ana's attempt a1, open and failing, with a hint and its answer, a paste and a time away. */
const ATTEMPT = testAttempt('a1', 'ana', {
  startedAt: ago(30),
  updatedAt: ago(5),
  status: 'tests_failed',
  currentCode: 'function sum() {}',
});
const EVENTS = [
  e.run('a1', ago(25), ['e1-t1']),
  e.hint('a1', ago(20), 2),
  e.paste('a1', ago(15), 80),
  e.focusLost('a1', ago(12)),
  e.focusGained('a1', ago(10), 2 * 60_000),
];
const ANSWER = testInteraction('a1', ago(20), {
  hintLevel: 2,
  transcript: 'Mira el caso de la lista vacía.',
});

describe('AttemptDetailPage', () => {
  let service: FakeLiveService;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(NOW);
    // jsdom lays nothing out, so it cannot scroll an entry into view
    Element.prototype.scrollIntoView = vi.fn();
    service = new FakeLiveService();
    service.details = () =>
      Promise.resolve(testDetail({ attempt: ATTEMPT, events: EVENTS, interactions: [ANSWER] }));
    service.snapshots = () =>
      Promise.resolve(testSnapshot({ attempts: [ATTEMPT], events: EVENTS }));
  });

  afterEach(() => {
    vi.useRealTimers();
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });

  async function renderPage(url = '/', attemptId = 'a1', settle = true, from?: string) {
    const reload = vi.fn();
    TestBed.configureTestingModule({
      // The editor is deferred, and jsdom has no viewport: each test renders it when it needs it
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [
        // A route with the generic title, as the real one: correcting the URL must not bring it back
        provideRouter([{ path: '**', title: 'Detalle del intento', children: [] }]),
        { provide: TitleStrategy, useExisting: AppTitleStrategy },
        LiveStore,
        { provide: GroupService, useValue: {} },
        { provide: LiveService, useValue: service },
        { provide: PageReloader, useValue: { reload } },
      ],
    });
    const router = TestBed.inject(Router);
    await router.navigateByUrl(url);
    const fixture = TestBed.createComponent(AttemptDetailPage);
    fixture.componentRef.setInput('attemptId', attemptId);
    if (from) fixture.componentRef.setInput('from', from);
    fixture.autoDetectChanges();
    if (settle) await fixture.whenStable();
    return { fixture, router, reload, store: TestBed.inject(LiveStore) };
  }

  const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

  it('shows whose attempt it is, where it stands, its evolution and its timeline', async () => {
    await renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Ana' })).toBeTruthy();
    expect(screen.getByText(/ejercicio 1/)).toBeTruthy();
    expect(screen.getByText('En directo')).toBeTruthy();
    const now = screen.getByRole('region', { name: 'Ahora' });
    expect(text(now)).toContain('4 de 5 superadas en la última ejecución');
    expect(text(now)).toContain('Pista de nivel 2');
    expect(text(now)).toContain('30 min de trabajo · 1 ejecución · 1 pista (nivel 2)');
    expect(text(now)).toContain('Pegó 80 caracteres');
    expect(text(now)).toContain('2 min fuera de la ventana');
    const evolution = screen.getByRole('region', { name: 'Evolución' });
    expect(within(evolution).getAllByRole('button')).toHaveLength(3);
    const timeline = screen.getByRole('list', { name: 'Línea temporal del intento' });
    const entries = within(timeline)
      .getAllByRole('listitem')
      .filter((item) => item.parentElement === timeline);
    expect(entries.map((entry) => text(entry).replace(/^\S+ \d\d:\d\d |^\d\d:\d\d /, ''))).toEqual([
      expect.stringContaining('Salió de la ventana · 2 min'),
      expect.stringContaining('Pegó 80 caracteres'),
      expect.stringContaining('Pidió una pista · nivel 2'),
      expect.stringContaining('Ejecutó las pruebas: 4 de 5 superadas'),
      expect.stringContaining('Abrió el ejercicio'),
    ]);
    expect(text(timeline)).toContain('Mira el caso de la lista vacía.');
    expect(TestBed.inject(Title).getTitle()).toBe(
      `Ana · ${BLOCK_EXERCISES[0].exercise.title} · TutorIA`,
    );
  });

  it('names the tab after the attempt the teacher ends up on, not one left while loading', async () => {
    let answerFirst: (detail: ReturnType<typeof testDetail>) => void = () => undefined;
    service.details = (attemptId) =>
      attemptId === 'a1'
        ? new Promise((resolve) => (answerFirst = resolve))
        : Promise.resolve(testDetail({ student: { id: 'bea', name: 'Bea' } }));
    const { fixture } = await renderPage('/', 'a1', false);

    fixture.componentRef.setInput('attemptId', 'a2');
    await fixture.whenStable();
    answerFirst(testDetail());
    await fixture.whenStable();

    expect(TestBed.inject(Title).getTitle()).toMatch(/^Bea · /);
  });

  it('puts the group of the attempt in the URL, and goes back to it', async () => {
    const { router } = await renderPage();

    const query = router.parseUrl(router.url).queryParamMap;
    expect(query.get(TEACHER_PARAMS.group)).toBe('g1');
    expect(query.has(TEACHER_PARAMS.block)).toBe(false);
    expect(service.snapshotCalls).toEqual(['g1/todos', 'g1/b1']);
    expect(screen.getByRole('link', { name: 'Volver a la sesión' }).getAttribute('href')).toBe(
      '/docente/en-vivo?grupo=g1',
    );
  });

  it('reads the attempt once the panel hears its group, so no change falls in between', async () => {
    let ready!: () => void;
    service.ready = () => new Promise((resolve) => (ready = resolve));
    const { fixture } = await renderPage('/?grupo=g1', 'a1', false);
    await vi.waitFor(() => expect(service.listener).not.toBeNull());
    expect(service.attemptDetail).not.toHaveBeenCalled();

    ready();
    await fixture.whenStable();

    expect(service.attemptDetail).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('heading', { level: 1, name: 'Ana' })).toBeTruthy();
  });

  it('reads the attempt again by a direct link, once the panel hears the group it learned', async () => {
    let ready!: () => void;
    service.ready = () => new Promise((resolve) => (ready = resolve));
    // A paste between the first read and the moment the panel hears the group
    const reads = [
      testDetail({ attempt: ATTEMPT, events: EVENTS }),
      testDetail({ attempt: ATTEMPT, events: [...EVENTS, e.paste('a1', ago(3), 120)] }),
    ];
    service.details = () => Promise.resolve(reads[service.attemptDetail.mock.calls.length - 1]);
    const { fixture } = await renderPage('/', 'a1', false);
    await vi.waitFor(() => {
      expect(service.listener).not.toBeNull();
      expect(service.attemptDetail).toHaveBeenCalledTimes(1);
    });

    ready();
    await fixture.whenStable();

    expect(service.attemptDetail).toHaveBeenCalledTimes(2);
    expect(text(screen.getByRole('list', { name: 'Línea temporal del intento' }))).toContain(
      'Pegó 120 caracteres',
    );
  });

  it('takes out the block of another group when it corrects the group', async () => {
    const { router } = await renderPage('/?grupo=g2&bloque=x9');

    expect(router.url).toBe(`/?${TEACHER_PARAMS.group}=g1`);
  });

  it.each(['/?grupo=g1&bloque=b2', '/?grupo=g1'])(
    'leaves the URL alone when it already has the group (%s)',
    async (url) => {
      const { router } = await renderPage(url);
      const navigate = vi.spyOn(router, 'navigate');

      service.send({ type: 'event', event: e.run('a1', NOW) });

      expect(navigate).not.toHaveBeenCalled();
      expect(router.url).toBe(url);
    },
  );

  it('goes back to the history of the group when opened from there', async () => {
    await renderPage('/?grupo=g1', 'a1', true, DETAIL_FROM_HISTORY);

    expect(screen.queryByRole('link', { name: 'Volver a la sesión' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Volver al histórico' }).getAttribute('href')).toBe(
      '/docente/historico?grupo=g1',
    );
  });

  it('goes back to the session keeping the block shown', async () => {
    await renderPage('/?grupo=g1&bloque=b2');

    expect(screen.getByRole('link', { name: 'Volver a la sesión' }).getAttribute('href')).toBe(
      '/docente/en-vivo?grupo=g1&bloque=b2',
    );
  });

  it('numbers the exercise inside its own block', async () => {
    const [exercise] = OTHER_BLOCK_EXERCISES;
    const attempt = { ...ATTEMPT, assignmentId: exercise.assignmentId };
    service.details = () => Promise.resolve(testDetail({ attempt, blockId: 'b2', exercise }));
    service.snapshots = () =>
      Promise.resolve(testSnapshot({ exercises: GROUP_EXERCISES, attempts: [attempt] }));

    await renderPage('/?grupo=g1&bloque=todos');

    expect(screen.getByText(/ejercicio 1/)).toBeTruthy();
  });

  it('adds what arrives live, sliding it in', async () => {
    const { fixture } = await renderPage('/?grupo=g1&bloque=b1');
    const later = NOW + 5000;
    vi.setSystemTime(later);

    service.send({ type: 'event', event: e.submit('a1', later) });
    service.send({
      type: 'interaction',
      interaction: testInteraction('a1', later, {
        trigger: 'question',
        studentMessage: '¿Por qué falla?',
      }),
    });
    await fixture.whenStable();

    const timeline = screen.getByRole('list', { name: 'Línea temporal del intento' });
    expect(text(timeline)).toContain('Preguntó al tutor');
    expect(text(timeline)).toContain('¿Por qué falla?');
    expect(text(timeline)).toContain('Entregó el ejercicio');
    expect(timeline.querySelectorAll('.animate-live-in')).toHaveLength(2);
  });

  it('filters the timeline, without the silences outside «Todo»', async () => {
    service.details = () =>
      Promise.resolve(
        testDetail({
          attempt: ATTEMPT,
          events: [e.run('a1', ago(25)), e.run('a1', ago(10))],
          interactions: [ANSWER],
        }),
      );
    service.snapshots = () => Promise.resolve(testSnapshot({ attempts: [ATTEMPT] }));
    const { fixture } = await renderPage();
    expect(screen.getByText(/10 min sin actividad/)).toBeTruthy();

    await user().click(screen.getByRole('radio', { name: 'Tutor 1' }));
    await fixture.whenStable();

    const timeline = screen.getByRole('list', { name: 'Línea temporal del intento' });
    expect(text(timeline)).toContain('Pidió una pista');
    expect(text(timeline)).not.toContain('Ejecutó');
    expect(screen.queryByText(/sin actividad/)).toBeNull();

    expect(screen.queryByRole('radio', { name: /Pegados y salidas/ })).toBeNull();
  });

  it('has no filters when there is nothing to filter', async () => {
    service.details = () =>
      Promise.resolve(testDetail({ attempt: ATTEMPT, events: [], interactions: [] }));
    service.snapshots = () => Promise.resolve(testSnapshot({ attempts: [ATTEMPT] }));
    await renderPage();

    expect(screen.queryByRole('radiogroup')).toBeNull();
    expect(screen.queryByRole('region', { name: 'Evolución' })).toBeNull();
    expect(screen.getByText('Todavía no ha ejecutado las pruebas')).toBeTruthy();
  });

  it('goes to the entry of a column, back to «Todo» if the filter hides it', async () => {
    const { fixture } = await renderPage();
    await user().click(screen.getByRole('radio', { name: 'Tutor 1' }));
    await fixture.whenStable();

    const evolution = screen.getByRole('region', { name: 'Evolución' });
    await user().click(within(evolution).getAllByRole('button')[0]);
    await fixture.whenStable();

    expect(screen.getByRole('radio', { name: /^Todo/ }).getAttribute('aria-checked')).toBe('true');
    expect(text(document.activeElement)).toContain('Ejecutó las pruebas: 4 de 5 superadas');
  });

  it('goes to the whole answer of the latest help, keeping the filter that shows it', async () => {
    const { fixture } = await renderPage();
    await user().click(screen.getByRole('radio', { name: 'Tutor 1' }));
    await fixture.whenStable();

    await user().click(screen.getByRole('button', { name: 'Ver entera' }));
    await fixture.whenStable();

    expect(screen.getByRole('radio', { name: 'Tutor 1' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(text(document.activeElement)).toContain('Mira el caso de la lista vacía.');
  });

  it('goes nowhere with an event the timeline does not tell', async () => {
    const { fixture } = await renderPage();
    const view = fixture.debugElement.query((element) => element.name === 'app-attempt-detail-view')
      .componentInstance as { goToEntry(id: string): void };
    const focused = document.activeElement;

    view.goToEntry('unknown');
    await fixture.whenStable();

    expect(document.activeElement).toBe(focused);
  });

  it('says why the student waits and takes them out of the queue when attended', async () => {
    const stuck = [1, 2, 3, 4].map((minutes) => e.run('a1', ago(minutes), ['e1-t1']));
    service.snapshots = () => Promise.resolve(testSnapshot({ attempts: [ATTEMPT], events: stuck }));
    const { fixture } = await renderPage('/?grupo=g1&bloque=b1');

    expect(text(screen.getByRole('status'))).toContain('Falla 4 veces seguidas la misma prueba');

    let undo = () => undefined as void;
    const notice = vi.spyOn(MatSnackBar.prototype, 'open').mockReturnValue({
      onAction: () => ({ subscribe: (next: () => void) => (undo = next) }),
    } as never);
    await user().click(screen.getByRole('button', { name: 'Marcar como atendido: Ana' }));
    await fixture.whenStable();

    expect(screen.queryByRole('button', { name: /Marcar como atendido/ })).toBeNull();
    expect(notice).toHaveBeenCalledWith('Ana sale de la cola', 'Deshacer');

    undo();
    await fixture.whenStable();
    expect(screen.getByRole('button', { name: 'Marcar como atendido: Ana' })).toBeTruthy();
  });

  it('links the other attempts of the student at the exercise', async () => {
    const practice = testAttempt('a2', 'ana', { number: 2, updatedAt: ago(1) });
    service.details = () =>
      Promise.resolve(testDetail({ attempt: practice, events: [], interactions: [] }));
    service.snapshots = () =>
      Promise.resolve(testSnapshot({ attempts: [ATTEMPT, practice], events: [] }));
    await renderPage('/?grupo=g1&bloque=b1', 'a2');

    expect(screen.getByText('Intento 2 · Repitiendo')).toBeTruthy();
    const attempts = screen.getByRole('navigation', {
      name: 'Intentos del alumno en este ejercicio',
    });
    const [first, second] = within(attempts).getAllByRole('link');
    expect(first.getAttribute('href')).toBe('/docente/en-vivo/a1?grupo=g1&bloque=b1');
    expect(second.getAttribute('aria-current')).toBe('page');
  });

  it.each([
    [DETAIL_FROM_HISTORY, '/docente/historico/a1?grupo=g1'],
    [DETAIL_FROM_STUDENT, '/docente/alumnos/ana/a1?grupo=g1'],
  ])('keeps the other attempts under the page it was opened from (%s)', async (from, path) => {
    const practice = testAttempt('a2', 'ana', { number: 2, updatedAt: ago(1) });
    service.details = () =>
      Promise.resolve(testDetail({ attempt: practice, events: [], interactions: [] }));
    service.snapshots = () =>
      Promise.resolve(testSnapshot({ attempts: [ATTEMPT, practice], events: [] }));
    const { fixture } = await renderPage('/?grupo=g1', 'a2', false, from);
    fixture.componentRef.setInput('studentId', 'ana');
    await fixture.whenStable();

    const attempts = screen.getByRole('navigation', {
      name: 'Intentos del alumno en este ejercicio',
    });
    expect(within(attempts).getAllByRole('link')[0].getAttribute('href')).toBe(path);
  });

  it('from the live panel, the name opens the page of the student, which goes back to it', async () => {
    await renderPage('/?grupo=g1&bloque=b2');

    expect(
      within(screen.getByRole('heading', { level: 1 }))
        .getByRole('link', { name: 'Ana' })
        .getAttribute('href'),
    ).toBe('/docente/alumnos/ana?grupo=g1&bloque=b2&desde=en-vivo');
  });

  it('goes back to the page of the student when opened from there, which the name also opens', async () => {
    const { fixture } = await renderPage('/?grupo=g1', 'a1', false, DETAIL_FROM_STUDENT);
    fixture.componentRef.setInput('studentId', 'ana');
    await fixture.whenStable();

    expect(screen.queryByRole('link', { name: 'Volver al histórico' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Volver a la ficha' }).getAttribute('href')).toBe(
      '/docente/alumnos/ana?grupo=g1',
    );
    expect(
      within(screen.getByRole('heading', { level: 1 }))
        .getByRole('link', { name: 'Ana' })
        .getAttribute('href'),
    ).toBe('/docente/alumnos/ana?grupo=g1');
  });

  it('links the attempts loaded with the detail, though the panel follows another block', async () => {
    const practice = testAttempt('a2', 'ana', { number: 2 });
    service.details = () =>
      Promise.resolve(
        testDetail({
          attempt: practice,
          siblings: [
            { id: 'a1', number: 1 },
            { id: 'a2', number: 2 },
          ],
        }),
      );
    service.snapshots = () => Promise.resolve(testSnapshot({ attempts: [] }));
    await renderPage('/?grupo=g1&bloque=b2', 'a2');

    const attempts = screen.getByRole('navigation', {
      name: 'Intentos del alumno en este ejercicio',
    });
    expect(within(attempts).getAllByRole('link').map(text)).toEqual(['1', '2']);
  });

  it('shows the code read only and offers the latest when the student changes it', async () => {
    const { fixture } = await renderPage('/?grupo=g1&bloque=b1');
    const [block] = await fixture.getDeferBlocks();
    await block.render(DeferBlockState.Complete);
    const code = () =>
      EditorView.findFromDOM(
        screen.getByRole('textbox', { name: 'Código del alumno' }),
      )?.state.doc.toString();
    expect(screen.getByRole('heading', { name: 'Código actual' })).toBeTruthy();
    expect(code()).toBe('function sum() {}');

    service.send({
      type: 'attempt',
      attempt: {
        ...ATTEMPT,
        currentCode: 'function sum(items) {}',
        updatedAt: new Date(NOW).toISOString(),
      },
    });
    await fixture.whenStable();
    await user().click(screen.getByRole('button', { name: 'Ver el actual' }));
    await fixture.whenStable();

    expect(code()).toBe('function sum(items) {}');
    expect(screen.queryByText('El código ha cambiado')).toBeNull();
  });

  it('marks an exercise without translation, and leaves out a block the panel does not know', async () => {
    const [entry] = BLOCK_EXERCISES;
    service.details = () =>
      Promise.resolve(
        testDetail({
          blockId: 'gone',
          exercise: {
            ...entry,
            exercise: { ...entry.exercise, sourceLocale: 'en', translations: {} },
          },
        }),
      );
    await renderPage();

    const title = screen.getByText(entry.exercise.title);
    expect(title.getAttribute('lang')).toBe('en');
    expect(text(title.parentElement)).not.toContain('b1');
  });

  it('shows the submitted code of a submitted attempt', async () => {
    const submitted = {
      ...ATTEMPT,
      status: 'submitted' as const,
      finalCode: 'function sum(items) { return 0; }',
      finishedAt: new Date(ago(5)).toISOString(),
    };
    service.details = () => Promise.resolve(testDetail({ attempt: submitted }));
    await renderPage();

    expect(screen.getByRole('heading', { name: 'Código entregado' })).toBeTruthy();
    expect(screen.queryByText('En directo')).toBeNull();
  });

  it('offers to reload the page when the editor cannot load', async () => {
    const { fixture, reload } = await renderPage();
    const [block] = await fixture.getDeferBlocks();
    await block.render(DeferBlockState.Error);

    await user().click(screen.getByRole('button', { name: 'Recargar' }));

    expect(reload).toHaveBeenCalled();
  });

  it('says it cannot find an attempt it cannot see', async () => {
    service.details = () => Promise.reject(new DataError('not_found'));
    await renderPage();

    expect(screen.getByRole('heading', { level: 1, name: 'Detalle del intento' })).toBeTruthy();
    expect(screen.getByText('No encontramos este intento')).toBeTruthy();
  });

  it('tries again after an error', async () => {
    service.details = () => Promise.reject(new DataError('network'));
    const { fixture } = await renderPage();
    service.details = () => Promise.resolve(testDetail());

    await user().click(screen.getByRole('button', { name: 'Reintentar' }));
    await fixture.whenStable();

    expect(screen.getByRole('heading', { level: 1, name: 'Ana' })).toBeTruthy();
  });

  it('shows a skeleton while it loads', async () => {
    service.details = () => new Promise(() => undefined);
    const { fixture } = await renderPage('/', 'a1', false);

    vi.advanceTimersByTime(1000);
    fixture.detectChanges();

    expect(screen.getByText('Cargando el intento…')).toBeTruthy();
  });
});
