import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { DOCUMENT, ErrorHandler } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MatButtonToggleHarness } from '@angular/material/button-toggle/testing';
import { MatDialogHarness } from '@angular/material/dialog/testing';
import { MatSlideToggleHarness } from '@angular/material/slide-toggle/testing';
import { MatSnackBarHarness } from '@angular/material/snack-bar/testing';
import { provideRouter } from '@angular/router';
import { within } from '@testing-library/angular';

import { provideSessionOf } from '../../auth/auth-testing';
import { ThemeService } from '../../core/theme-service';
import { ShowcasePage } from './showcase-page';

describe('ShowcasePage', () => {
  let fixture: ComponentFixture<ShowcasePage>;
  let loader: HarnessLoader;
  let overlays: HarnessLoader;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideSessionOf(null), provideRouter([])],
    });
    fixture = TestBed.createComponent(ShowcasePage);
    loader = TestbedHarnessEnvironment.loader(fixture);
    overlays = TestbedHarnessEnvironment.documentRootLoader(fixture);
    await fixture.whenStable();
  });

  afterEach(() => localStorage.clear());

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('leads back to the app, as it has no menu of its own (production, D-053)', () => {
    const element = fixture.nativeElement as HTMLElement;
    const back = [...element.querySelectorAll('a')].find((link) =>
      link.textContent?.includes('Volver a la app'),
    );

    expect(back?.getAttribute('href')).toBe('/');
  });

  it('shows the page title and one heading per section', () => {
    const element = fixture.nativeElement as HTMLElement;
    const headings = [...element.querySelectorAll('h2')].map((h) => h.textContent?.trim());

    expect(element.querySelector('h1')?.textContent).toContain('Muestrario de la interfaz');
    expect(headings).toEqual([
      'Colores',
      'Tipografía',
      'Botones',
      'Piezas propias con Tailwind',
      'Mascota',
      'Reacciones',
      'Tarjetas y pestañas',
      'Formulario con Signal Forms',
      'Tabla con ordenación y paginación',
      'Progreso, avisos y diálogos',
      'Editor de código',
      'Llamada con el tutor',
      'Ayuda guiada',
      'Bocadillo del tutor',
      'Lo que enseña el tutor',
      'Modo examen',
      'Resultados de las pruebas',
      'Panel en vivo',
      'Dónde está la clase',
      'Histórico',
      'Detalle del intento',
      'Ahora',
      'Cómo lo resolvió',
      'Evolución',
      'Ficha del alumno',
      'Demo pública',
      'Carga, vacío y error',
    ]);
  });

  it('shows the notice of where the audio goes (6.1b), also with the download (7.4m)', async () => {
    const notice = within(fixture.nativeElement as HTMLElement)
      .getByRole('heading', { name: 'Aviso del audio (6.1b)' })
      .closest('div') as HTMLElement;
    const [plain, downloadable] = within(notice).getAllByRole('status');
    expect(plain.textContent).toContain('TutorIA no lo graba');
    expect(within(plain).getByRole('button', { name: 'Entendido' })).toBeTruthy();

    // The sample download takes a while and fails, to see both states
    vi.useFakeTimers();
    try {
      within(downloadable)
        .getByRole('button', { name: /Reconocer en este equipo/ })
        .click();
      fixture.detectChanges();
      expect(within(downloadable).getByRole('button', { name: /Descargando…/ })).toBeTruthy();
      await vi.runAllTimersAsync();
      fixture.detectChanges();
      expect(downloadable.textContent).toContain('No se ha podido descargar.');
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows a zone with scroll shadows that the keyboard can reach and scroll', () => {
    const element = fixture.nativeElement as HTMLElement;
    const zone = element.querySelector<HTMLElement>('.scroll-shadows');

    expect(zone?.getAttribute('tabindex')).toBe('0');
    expect(zone?.getAttribute('aria-label')).toBe('Ejemplo de zona con sombras de desplazamiento');
    expect(zone?.querySelectorAll('p')).toHaveLength(8);
  });

  it('raises what floats at the foot of a page over the teacher’s mascot, only with one (7.4o)', () => {
    const element = fixture.nativeElement as HTMLElement;
    const [withMascot, without] = Array.from(
      element.querySelectorAll<HTMLElement>('.above-mascot-4'),
      (button) => button.parentElement as HTMLElement,
    );

    expect(withMascot.style.getPropertyValue('--mascot-room')).toBe('4rem');
    expect(withMascot.querySelector('app-mascot')).not.toBeNull();
    expect(without.style.getPropertyValue('--mascot-room')).toBe('');
    expect(without.querySelector('app-mascot')).toBeNull();
  });

  it('shows the code editor, editable and read only, and the states of the save indicator', () => {
    const page = within(fixture.nativeElement as HTMLElement);
    const editable = page.getByRole('textbox', { name: 'Código de ejemplo editable' });
    const readonly = page.getByRole('textbox', { name: 'Código de ejemplo de solo lectura' });

    expect(editable.textContent).toContain('function sum(numbers)');
    expect(editable.getAttribute('aria-readonly')).toBeNull();
    expect(readonly.getAttribute('aria-readonly')).toBe('true');
    expect(text()).toContain('Guardando…');
    expect(text()).toContain('Guardado');
    expect(text()).toContain('No se ha guardado');
  });

  it('offers the language menu of the app, to see the pieces in each language', () => {
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('app-language-menu button')?.textContent).toContain(
      'Cambiar el idioma',
    );
  });

  it('shows the brand of the shells in its bar', () => {
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('header a app-mascot')?.parentElement?.textContent).toContain(
      'TutorIA',
    );
  });

  it('switches the colour mode from the toggle group', async () => {
    const root = TestBed.inject(DOCUMENT).documentElement;
    const dark = await loader.getHarness(MatButtonToggleHarness.with({ text: /Oscuro/ }));

    await dark.check();

    expect(TestBed.inject(ThemeService).mode()).toBe('dark');
    expect(root.style.colorScheme).toBe('dark');
    expect(await dark.isChecked()).toBe(true);
  });

  it('switches the colour palette from its toggle group (7.3)', async () => {
    const root = TestBed.inject(DOCUMENT).documentElement;
    const violet = await loader.getHarness(MatButtonToggleHarness.with({ text: /Violeta/ }));

    await violet.check();

    expect(TestBed.inject(ThemeService).palette()).toBe('violet');
    expect(root.dataset['palette']).toBe('violet');
    root.removeAttribute('data-palette');
  });

  it('shows the mascot in each mood and with each accessory', async () => {
    const element = fixture.nativeElement as HTMLElement;
    // Only those of its section: the brand of the bar has another one
    const section = element.querySelector('[aria-labelledby="mascot-title"]') as HTMLElement;
    const mascots = () => [...section.querySelectorAll('app-mascot')];
    // The mascot is decorative (aria-hidden), so its accessories are found by data-testid (4.8)
    const count = (testId: string) => section.querySelectorAll(`[data-testid="${testId}"]`).length;

    expect(mascots()).toHaveLength(2);
    expect(count('mascot-headset')).toBe(2);
    expect(count('mascot-bow-tie')).toBe(2);

    await (await loader.getHarness(MatButtonToggleHarness.with({ text: 'Pensando' }))).check();
    expect(mascots().every((mascot) => mascot.classList.contains('mascot-thinking'))).toBe(true);

    await (await loader.getHarness(MatSlideToggleHarness.with({ label: 'Auriculares' }))).toggle();
    await (await loader.getHarness(MatSlideToggleHarness.with({ label: 'Pajarita' }))).toggle();
    expect(count('mascot-headset')).toBe(0);
    expect(count('mascot-bow-tie')).toBe(0);
  });

  it('plays each reaction of the catalog with the real overlay, and turns them off', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const section = element.querySelector('[aria-labelledby="reactions-title"]') as HTMLElement;
    const mascot = section.querySelector('app-mascot') as HTMLElement;
    // The overlay is decorative (aria-hidden): only its data-testid finds it (4.8)
    const pieces = () =>
      section.querySelectorAll('[data-testid="reaction-overlay"] .reaction-piece').length;
    const play = async (label: string) => {
      await (await loader.getHarness(MatButtonHarness.with({ text: new RegExp(label) }))).click();
      await fixture.whenStable();
    };

    for (const label of ['Corazones', 'Lanzamiento', '¿En serio?', 'Enfado de broma']) {
      expect(
        await loader.getHarness(MatButtonHarness.with({ text: new RegExp(label) })),
      ).toBeTruthy();
    }
    await (await loader.getHarness(MatButtonToggleHarness.with({ text: 'Intensidad 1' }))).check();
    await play('Fiesta');
    const playing = pieces();
    expect(playing).toBeGreaterThan(0);
    expect(mascot.classList).toContain('mascot-move-cheer');

    // Turned off: the reaction on screen finishes, but no new one comes, nor does the mascot move
    await (await loader.getHarness(MatButtonToggleHarness.with({ text: 'Desactivadas' }))).check();
    await play('Ánimo');
    expect(pieces()).toBe(playing);
    expect(mascot.classList).not.toContain('mascot-move-hop');
  });

  it('confirms the submission in the dialog', async () => {
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Entregar…' }))).click();
    const dialog = await overlays.getHarness(MatDialogHarness);

    expect(await dialog.getTitleText()).toBe('¿Entregar el ejercicio?');
    await (await dialog.getHarness(MatButtonHarness.with({ text: 'Entregar' }))).click();

    await vi.waitFor(() => expect(text()).toContain('Ejercicio entregado'));
  });

  it('asks before deleting, and cancels with «Cancelar» (4.3)', async () => {
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Borrar…' }))).click();
    let dialog = await overlays.getHarness(MatDialogHarness);
    expect(await dialog.getTitleText()).toBe('¿Borrar «Año bisiesto»?');
    await (await dialog.getHarness(MatButtonHarness.with({ text: 'Cancelar' }))).click();
    await vi.waitFor(() => expect(text()).toContain('Borrado cancelado'));

    await (await loader.getHarness(MatButtonHarness.with({ text: 'Borrar…' }))).click();
    dialog = await overlays.getHarness(MatDialogHarness);
    await (await dialog.getHarness(MatButtonHarness.with({ text: 'Borrar' }))).click();
    await vi.waitFor(() => expect(text()).toContain('Ejercicio borrado'));
  });

  it('reports a cancelled submission', async () => {
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Entregar…' }))).click();
    const dialog = await overlays.getHarness(MatDialogHarness);

    await (await dialog.getHarness(MatButtonHarness.with({ text: 'Cancelar' }))).click();

    await vi.waitFor(() => expect(text()).toContain('Entrega cancelada'));
  });

  it('shows the loading, empty and error states, and replays the loading', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const before = element.querySelector('app-loading-skeleton');

    await (await loader.getHarness(MatButtonHarness.with({ text: 'Repetir la carga' }))).click();
    const retry = MatButtonHarness.with({
      text: 'Reintentar',
      ancestor: '[aria-labelledby="states-title"]',
    });
    await (await loader.getHarness(retry)).click();

    expect(element.querySelector('app-loading-skeleton')).not.toBe(before);
    expect(text()).toContain('Aún no tienes ejercicios asignados');
    expect(text()).toContain('No hay conexión');
    expect(text()).toContain('Reintentos: 1');
  });

  it('shows the pieces of the live panel', () => {
    const element = fixture.nativeElement as HTMLElement;
    const section = element.querySelector('[aria-labelledby="live-title"]') as HTMLElement;

    const strip = section.querySelector('app-live-class') as HTMLElement;
    expect(strip.querySelectorAll('.h-16 > div')).toHaveLength(12);
    expect(strip.textContent).toContain('Hugo sigue en el 2');
    expect(
      section.querySelector('app-live-class + div app-live-bar')?.querySelectorAll('span'),
    ).toHaveLength(4);
    expect(section.textContent).toContain('Para explicar a todos');
    expect(section.querySelectorAll('app-live-chip')).toHaveLength(6);
  });

  it('shows the card of a call in its five states (6.1c)', () => {
    const element = fixture.nativeElement as HTMLElement;
    const section = element.querySelector('[aria-labelledby="call-title"]') as HTMLElement;
    const cards = [...section.querySelectorAll('app-call-bar')];
    expect(cards.map((card) => card.querySelector('[aria-live]')?.textContent?.trim())).toEqual([
      'Te escucho',
      'Te escucho',
      'Pensando…',
      'Hablando…',
      'En espera',
    ]);
    expect(cards[1].textContent).toContain('¿Por qué me da undefined');
    expect(cards[3].textContent).toContain('Fíjate en qué devuelve');
  });

  it('shows the bubble of the folded tutor in its three states, the welcome of the mascot and a help reaction (6.2d, 7.4k)', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const section = within(
      element.querySelector('[aria-labelledby="bubble-title"]') as HTMLElement,
    );
    const pieces = () =>
      element.querySelectorAll('[data-testid="reaction-overlay"] .reaction-piece').length;

    expect(element.querySelectorAll('app-tutor-bubble')).toHaveLength(4);
    expect(
      section.getByRole('button', { name: 'Abrir el tutor: ¿Te ayudo a elegir ejercicio?' }),
    ).toBeTruthy();
    expect(
      section.getByRole('button', {
        name: /^Abrir el tutor: Fíjate en qué devuelve fizzBuzz\(0\)/,
      }),
    ).toBeTruthy();
    expect(
      section.getByRole('button', {
        name: 'Abrir el tutor: No he podido responder. Ábreme para reintentar',
      }),
    ).toBeTruthy();
    expect(section.getAllByRole('button', { name: 'Cerrar el aviso' })).toHaveLength(3);

    // Small whatever the intensity, as the tutor stepping in to help
    await (await loader.getHarness(MatButtonHarness.with({ text: /reacción reducida/ }))).click();
    await fixture.whenStable();
    expect(pieces()).toBe(1);
  });

  it('shows what the tutor draws in each form, and its suggested replies (7.4k4b)', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const section = element.querySelector('[aria-labelledby="tutor-data-title"]') as HTMLElement;
    const shown = within(section);

    expect(section.querySelectorAll('app-shown-data figure')).toHaveLength(6);
    expect(section.querySelectorAll('app-progress-card')).toHaveLength(1);
    expect(section.querySelectorAll('app-bar-chart')).toHaveLength(2);
    expect(section.querySelectorAll('app-pie-chart')).toHaveLength(2);
    expect(shown.getByRole('table', { name: 'Tus fechas de entrega' })).toBeTruthy();

    shown.getByRole('button', { name: 'Ponme el siguiente' }).click();
    await fixture.whenStable();
    expect(section.textContent).toContain('Has elegido: Ponme el siguiente');
  });

  it('rates an answer of the tutor, and takes the thumb back («¿Te ha ayudado?», 7.4i4)', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const section = element.querySelector('[aria-labelledby="pieces-title"]') as HTMLElement;
    const pieces = within(section);
    const yes = () => pieces.getAllByRole('button', { name: 'Sí, me ha ayudado' })[0];

    expect(section.textContent).toContain('Elegido: nada todavía');

    yes().click();
    await fixture.whenStable();
    expect(section.textContent).toContain('Elegido: sí, le ha ayudado');

    pieces.getAllByRole('button', { name: 'No me ha ayudado' })[0].click();
    await fixture.whenStable();
    expect(section.textContent).toContain('Elegido: no');

    pieces.getAllByRole('button', { name: 'No me ha ayudado' })[0].click();
    await fixture.whenStable();
    expect(section.textContent).toContain('Elegido: nada todavía');
    expect(pieces.getByText('No se pudo guardar')).toBeTruthy();
  });

  it('shows «Pregúntale al tutor» beside the examples that fail (6.2d)', () => {
    const element = fixture.nativeElement as HTMLElement;
    const section = within(
      element.querySelector('[aria-labelledby="results-title"]') as HTMLElement,
    );

    expect(section.getAllByRole('button', { name: /^Pregúntale al tutor/ })).toHaveLength(3);
  });

  it('shows the pieces of the history', () => {
    const element = fixture.nativeElement as HTMLElement;
    const section = element.querySelector(
      '[aria-labelledby="history-sample-title"]',
    ) as HTMLElement;

    expect(section.querySelectorAll('[data-testid="chart-bar"]')).toHaveLength(5);
    expect(section.querySelectorAll('caption')).toHaveLength(2);
    expect(section.textContent).toContain('14 en las últimas 24 horas');
    expect(section.textContent).toContain('Hugo Martín (falta 1 de 3)');
    expect(section.textContent).toContain('22 de 24 lo han entregado todo');
  });

  it('shows the pieces of the student page (7.4j)', () => {
    const element = fixture.nativeElement as HTMLElement;
    const section = element.querySelector(
      '[aria-labelledby="student-sample-title"]',
    ) as HTMLElement;

    expect(section.textContent).toContain('5 de 9 ejercicios superados');
    expect(section.querySelectorAll('[data-testid="chart-bar"]')).toHaveLength(3);
    expect(section.textContent).toContain('Se atascó en una prueba en 1 ejercicio');
    expect(within(section).getByRole('table')).toBeTruthy();
    const history = element.querySelector(
      '[aria-labelledby="history-sample-title"]',
    ) as HTMLElement;
    expect(
      within(history).getAllByRole('link', { name: 'Aya Benali' })[0].getAttribute('href'),
    ).toBe('/docente/alumnos/a?grupo=sample');
  });

  it('shows the pieces of the attempt detail, and grows the evolution with a run more', async () => {
    const element = fixture.nativeElement as HTMLElement;
    const section = element.querySelector('[aria-labelledby="detail-sample-title"]') as HTMLElement;
    const columns = () => section.querySelectorAll('[data-testid="run-bar"]');

    expect(section.querySelectorAll('app-attempt-now-card')).toHaveLength(2);
    expect(columns()).toHaveLength(4);

    await (
      await loader.getHarness(MatButtonHarness.with({ text: 'Añadir una ejecución' }))
    ).click();
    await (
      await loader.getHarness(MatButtonHarness.with({ text: 'Añadir una ejecución' }))
    ).click();

    expect(columns()).toHaveLength(6);
    expect(columns()[4].getAttribute('style')).toContain('height: 0%');
    expect(columns()[5].classList).toContain('animate-column-in');
  });

  it('shows a snack bar notice', async () => {
    await (await loader.getHarness(MatButtonHarness.with({ text: 'Mostrar aviso' }))).click();
    const snackBar = await overlays.getHarness(MatSnackBarHarness);

    expect(await snackBar.getMessage()).toBe('Código guardado');
    expect(await snackBar.getActionDescription()).toBe('Cerrar');
  });

  it('raises an error nobody catches, to see the notice of the app', async () => {
    const handleError = vi
      .spyOn(TestBed.inject(ErrorHandler), 'handleError')
      .mockImplementation(() => undefined);

    await (await loader.getHarness(MatButtonHarness.with({ text: 'Provocar un error' }))).click();

    expect(handleError).toHaveBeenCalledWith(new Error('Error provocado desde el muestrario'));
  });
});
