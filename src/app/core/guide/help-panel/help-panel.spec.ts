import { MatDialogRef } from '@angular/material/dialog';
import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { IS_MAC } from '../../is-mac';
import { GuideStore } from '../guide-store';
import { FakeGuideStore, guideTask } from '../guide-testing';
import type { GuideTask } from '../guide-task';
import { HelpPanel } from './help-panel';

const START = guideTask('Empezar un ejercicio', {
  doneBy: 'started',
  screen: 'catalog',
  place: 'catalog',
});
const RUN = guideTask('Ejecutar las pruebas', { screen: 'workspace' });
const THEME = guideTask('Cambiar el tema', { keywords: ['oscuro'], screen: 'catalog' });
const PRACTISE = guideTask('Practicar de nuevo', {
  screen: 'workspace',
  place: 'submittedExercise',
  unavailable: 'Cuando hayas entregado un ejercicio',
});
const TOUR = guideTask('Conocer tus ejercicios', { tourOf: 'catalog', screen: 'catalog' });

function text(element: Element): string {
  return element.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

describe('HelpPanel', () => {
  let guide: FakeGuideStore;
  let close: ReturnType<typeof vi.fn>;

  async function renderPanel(
    tasks: readonly GuideTask[] = [START, RUN, THEME, PRACTISE],
    firstStepIds: readonly string[] = [START.id, RUN.id],
    mac = false,
  ) {
    guide.tasks.set(tasks);
    guide.firstStepIds.set(firstStepIds);
    close = vi.fn();
    await render(HelpPanel, {
      providers: [
        { provide: GuideStore, useValue: guide },
        { provide: MatDialogRef, useValue: { close } },
        { provide: IS_MAC, useValue: mac },
      ],
    });
  }

  const region = (name: string) => screen.getByRole('region', { name });

  beforeEach(() => {
    guide = new FakeGuideStore();
    guide.facts.set({ known: new Set(['started']), places: { catalog: ['/alumno'] } });
  });

  it('reads the facts again when it opens, and has a title and a way to close', async () => {
    await renderPanel();

    expect(guide.refreshFacts).toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Ayuda', level: 2 }).id).toBe('help-panel-title');
    expect(screen.getByRole('button', { name: 'Cerrar la ayuda' })).toBeTruthy();
  });

  describe('first steps', () => {
    it('show their progress and which are done', async () => {
      await renderPanel();

      const steps = region('Primeros pasos');
      expect(within(steps).getByText('1 de 2')).toBeTruthy();
      expect(
        within(steps)
          .getByRole('progressbar', { name: 'Primeros pasos hechos' })
          .getAttribute('aria-valuenow'),
      ).toBe('50');
      expect(
        within(steps).getByRole('button', { name: 'Empezar un ejercicio , hecha' }),
      ).toBeTruthy();
      expect(within(steps).getByRole('button', { name: 'Ejecutar las pruebas' })).toBeTruthy();
    });

    it('start one, closing the panel', async () => {
      await renderPanel();

      await userEvent.click(
        within(region('Primeros pasos')).getByRole('button', { name: 'Ejecutar las pruebas' }),
      );

      expect(close).toHaveBeenCalled();
      expect(guide.startTask).toHaveBeenCalledWith(RUN);
    });

    it('hide with «Ya sé usarla»', async () => {
      await renderPanel();

      await userEvent.click(screen.getByRole('button', { name: 'Ya sé usarla' }));

      expect(guide.hideFirstSteps).toHaveBeenCalled();
    });

    it('make way for a celebration once all are done, until it is acknowledged', async () => {
      guide.facts.set({ known: new Set(['started']), places: {} });
      guide.state.set({ done: { [RUN.id]: 'ayer' } });
      await renderPanel();

      expect(screen.queryByRole('region', { name: 'Primeros pasos' })).toBeNull();
      const done = region('¡Ya sabes lo básico!');
      await userEvent.click(within(done).getByRole('button', { name: 'Entendido' }));
      expect(guide.hideFirstSteps).toHaveBeenCalled();

      guide.state.set({ done: { [RUN.id]: 'ayer' }, firstStepsHidden: true });
      await screen.findByRole('region', { name: '¿Cómo se hace…?' });
      expect(screen.queryByRole('region', { name: '¡Ya sabes lo básico!' })).toBeNull();
    });

    it('do not show without any', async () => {
      await renderPanel([THEME]);

      expect(screen.queryByRole('region', { name: 'Primeros pasos' })).toBeNull();
      expect(screen.queryByRole('region', { name: '¡Ya sabes lo básico!' })).toBeNull();
    });
  });

  describe('how is it done', () => {
    it('lists the tasks of the open screen first, without the first steps above', async () => {
      guide.screen.set('workspace');
      await renderPanel();

      const buttons = within(region('¿Cómo se hace…?')).getAllByRole('button');
      expect(buttons).toHaveLength(2);
      expect(buttons[0].textContent).toContain('Practicar de nuevo');
      expect(buttons[1].textContent).toContain('Cambiar el tema');
    });

    it('says what each task achieves, or why it is not possible yet', async () => {
      await renderPanel();
      const howTo = region('¿Cómo se hace…?');

      const theme = within(howTo).getByRole('button', { name: 'Cambiar el tema' });
      expect(theme.getAttribute('aria-describedby')).toBe('help-task-Cambiar el tema');
      expect(within(howTo).getByText('Resumen de Cambiar el tema')).toBeTruthy();
      const practise = within(howTo).getByRole('button', { name: 'Practicar de nuevo' });
      expect(practise.getAttribute('aria-disabled')).toBe('true');
      expect(
        within(howTo).getByText('No disponible: Cuando hayas entregado un ejercicio'),
      ).toBeTruthy();

      await userEvent.click(practise);
      expect(guide.startTask).not.toHaveBeenCalled();
      await userEvent.click(theme);
      expect(guide.startTask).toHaveBeenCalledWith(THEME);
    });

    it('marks a task done, and says why a first step cannot start yet', async () => {
      guide.state.set({ firstStepsHidden: true, done: { [THEME.id]: 'ayer' } });
      guide.facts.set({ known: new Set(), places: {} });
      await renderPanel(
        [guideTask('Entregar', { place: 'openExercise', unavailable: 'Sin ejercicios' }), THEME],
        ['Entregar'],
      );

      expect(screen.getByRole('button', { name: 'Cambiar el tema , hecha' })).toBeTruthy();
      expect(screen.getByText('No disponible: Sin ejercicios')).toBeTruthy();
    });

    it('filters them by title and keywords, every task included, and says when none matches', async () => {
      await renderPanel();
      const filter = screen.getByRole('searchbox', { name: 'Busca una tarea' });

      await userEvent.type(filter, 'OSCURO');
      expect(within(region('¿Cómo se hace…?')).getAllByRole('button')).toHaveLength(1);

      await userEvent.clear(filter);
      await userEvent.type(filter, 'ejecutar');
      expect(
        within(region('¿Cómo se hace…?')).getByRole('button', { name: 'Ejecutar las pruebas' }),
      ).toBeTruthy();

      await userEvent.clear(filter);
      await userEvent.type(filter, 'nada');
      expect(screen.getByText('Ninguna tarea coincide con «nada».')).toBeTruthy();
    });
  });

  describe('this screen', () => {
    it('tours it, piece by piece', async () => {
      guide.screenTour.set(TOUR);
      await renderPanel();

      await userEvent.click(screen.getByRole('button', { name: /Recorrer esta pantalla/ }));

      expect(close).toHaveBeenCalled();
      expect(guide.startTask).toHaveBeenCalledWith(TOUR);
    });

    it('shows its beacons, and hides them once shown', async () => {
      guide.hasBeacons.set(true);
      await renderPanel();

      await userEvent.click(screen.getByRole('button', { name: /Ayuda de esta pantalla/ }));
      expect(guide.showBeacons).toHaveBeenCalled();

      guide.beaconsShown.set(true);
      await userEvent.click(
        await screen.findByRole('button', { name: /Ocultar la ayuda de esta pantalla/ }),
      );
      expect(guide.hideBeacons).toHaveBeenCalled();
      expect(close).toHaveBeenCalledTimes(2);
    });

    it('has no tiles on a screen without them, and always the welcome', async () => {
      await renderPanel();

      expect(screen.queryByRole('button', { name: /Recorrer esta pantalla/ })).toBeNull();
      expect(screen.queryByRole('button', { name: /Ayuda de esta pantalla/ })).toBeNull();
      await userEvent.click(screen.getByRole('button', { name: 'Ver la bienvenida' }));

      expect(close).toHaveBeenCalled();
      expect(guide.startWelcome).toHaveBeenCalled();
    });
  });

  describe('keyboard shortcuts (7.4h1)', () => {
    const scroller = () => document.querySelector('mat-dialog-content') as HTMLElement;
    let scrollTo: ReturnType<typeof vi.fn<(options: ScrollToOptions) => void>>;

    beforeEach(() => {
      // jsdom has no layout
      scrollTo = vi.fn<(options: ScrollToOptions) => void>();
      Element.prototype.scrollTo = scrollTo as unknown as Element['scrollTo'];
    });

    afterEach(() => {
      delete (Element.prototype as Partial<Element>).scrollTo;
    });

    it('take the place of the help from their top, grouped by where they work', async () => {
      await renderPanel();
      Object.defineProperty(scroller(), 'scrollTop', { value: 640, configurable: true });

      expect(screen.queryByRole('term')).toBeNull();

      await userEvent.click(screen.getByRole('button', { name: 'Atajos de teclado' }));

      const title = screen.getByRole('heading', { level: 2, name: 'Atajos de teclado' });
      await vi.waitFor(() => expect(document.activeElement).toBe(title));
      expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
      expect(screen.queryByRole('heading', { name: '¿Cómo se hace…?' })).toBeNull();
      expect(
        screen.getByRole('heading', { level: 3, name: 'En el editor de código' }),
      ).toBeTruthy();
      expect(screen.getAllByRole('term').map(text).slice(0, 2)).toEqual(['?', 'Ctrl + Intro']);
      expect(screen.getAllByRole('definition')[1].textContent?.trim()).toBe('Ejecutar las pruebas');
      expect(screen.queryByRole('button', { name: 'Atajos de teclado' })).toBeNull();
      expect(close).not.toHaveBeenCalled();
    });

    it('go back to the help where it was, with the focus on what opened them', async () => {
      await renderPanel();
      Object.defineProperty(scroller(), 'scrollTop', { value: 640, configurable: true });
      await userEvent.click(screen.getByRole('button', { name: 'Atajos de teclado' }));

      await userEvent.click(screen.getByRole('button', { name: 'Volver a la ayuda' }));

      await vi.waitFor(() =>
        expect(document.activeElement).toBe(
          screen.getByRole('button', { name: 'Atajos de teclado' }),
        ),
      );
      expect(scrollTo).toHaveBeenLastCalledWith({ top: 640 });
      expect(screen.getByRole('heading', { level: 2, name: 'Ayuda' })).toBeTruthy();
      expect(screen.queryByRole('term')).toBeNull();
    });

    it('name the keys of a Mac on a Mac', async () => {
      await renderPanel(undefined, undefined, true);
      await userEvent.click(screen.getByRole('button', { name: 'Atajos de teclado' }));

      expect(screen.getAllByRole('term')[1].textContent?.trim()).toBe('⌘ + Intro');
    });
  });
});
