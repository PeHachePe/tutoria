import { HarnessLoader } from '@angular/cdk/testing';
import { withoutHistory } from '../../data/mock/fixtures/history';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import {
  MatButtonToggleGroupHarness,
  MatButtonToggleHarness,
} from '@angular/material/button-toggle/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { MatSlideToggleHarness } from '@angular/material/slide-toggle/testing';
import { provideRouter } from '@angular/router';

import { SEED } from '../../data/mock/fixtures/seed';
import { DAW_STUDENT_IDS, TEACHER_ID } from '../../data/mock/fixtures/users';
import { MockDb } from '../../data/mock/mock-db';
import { MockNetwork } from '../../data/mock/mock-network';
import { ClassSimulator } from '../class-simulator';
import { DevProactivity } from '../dev-proactivity';
import { DevToolbar } from './dev-toolbar';
import { PageReloader } from '../../core/page-reloader';

describe('DevToolbar', () => {
  let fixture: ComponentFixture<DevToolbar>;
  let loader: HarnessLoader;
  let db: MockDb;
  const reload = vi.fn();
  const openHome = vi.fn();

  beforeEach(async () => {
    localStorage.clear();
    reload.mockReset();
    openHome.mockReset();
    TestBed.configureTestingModule({
      providers: [{ provide: PageReloader, useValue: { reload, openHome } }, provideRouter([])],
    });
    db = TestBed.inject(MockDb);
    // This year alone: the classes and students of the years before are not what these test
    withoutHistory(db);
    fixture = TestBed.createComponent(DevToolbar);
    loader = TestbedHarnessEnvironment.loader(fixture);
    await fixture.whenStable();
  });

  afterEach(() => localStorage.clear());

  function element(): HTMLElement {
    return fixture.nativeElement as HTMLElement;
  }

  function toggleButton(): HTMLButtonElement {
    return element().querySelector('button[aria-label="Herramientas de desarrollo"]')!;
  }

  async function openPanel(): Promise<void> {
    toggleButton().click();
    await fixture.whenStable();
  }

  function select(label: string): Promise<MatSelectHarness> {
    return loader.getHarness(MatSelectHarness.with({ label }));
  }

  it('starts closed, as a disclosure button inside its own landmark', () => {
    expect(element().querySelector('aside')?.getAttribute('aria-label')).toBe(
      'Herramientas de desarrollo',
    );
    expect(toggleButton().getAttribute('aria-expanded')).toBe('false');
    expect(toggleButton().getAttribute('aria-controls')).toBe('dev-toolbar-panel');
    expect(element().querySelector('#dev-toolbar-panel')).toBeNull();
  });

  it('opens the panel with its sections', async () => {
    await openPanel();

    expect(toggleButton().getAttribute('aria-expanded')).toBe('true');
    expect(element().querySelector('#dev-toolbar-panel h2')?.textContent).toBe(
      'Herramientas de desarrollo',
    );
    expect([...element().querySelectorAll('h3')].map((h) => h.textContent)).toEqual([
      'Páginas de desarrollo',
      'Sesión',
      'Red simulada',
      'Tutor proactivo',
      'Datos simulados',
      'Simular la clase',
      'Herramientas del tutor y WebMCP',
      'Últimos eventos',
    ]);
    expect(element().textContent).toContain('Sin sesión');
  });

  it('links to the development pages', async () => {
    await openPanel();

    const links = [...element().querySelectorAll('nav a')].map((a) => [
      a.textContent?.trim(),
      a.getAttribute('href'),
    ]);
    expect(links).toEqual([
      ['Muestrario', '/dev/ui'],
      ['Banco de eco', '/dev/eco'],
    ]);
  });

  it('closes with the close button or Escape, giving the focus back to the toggle', async () => {
    await openPanel();
    const close = await loader.getHarness(
      MatButtonHarness.with({ selector: '[aria-label="Cerrar las herramientas de desarrollo"]' }),
    );
    await close.click();
    expect(element().querySelector('#dev-toolbar-panel')).toBeNull();
    expect(document.activeElement).toBe(toggleButton());

    await openPanel();
    element()
      .querySelector('#dev-toolbar-panel')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(element().querySelector('#dev-toolbar-panel')).toBeNull();
    expect(document.activeElement).toBe(toggleButton());
  });

  it('ignores Escape while the panel is closed', async () => {
    const outside = document.createElement('button');
    document.body.append(outside);
    outside.focus();

    toggleButton().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();

    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  describe('session', () => {
    it('lists the active users by role and group', async () => {
      await openPanel();
      const users = await select('Entrar como');
      await users.open();

      const groups = await users.getOptionGroups();
      const labels = await Promise.all(groups.map((group) => group.getLabelText()));
      expect(labels).toEqual([
        'Administración',
        'Profesorado',
        'Alumnado de 1.º DAW A',
        'Alumnado de 1.º DAM B',
      ]);
      const options = await users.getOptions();
      expect(options).toHaveLength(1 + 1 + 3 + 24 + 7);
      expect(await options[0].getText()).toBe('Sin sesión');
      const names = await Promise.all(options.map((option) => option.getText()));
      expect(names).not.toContain('Raúl Medina Cortés');
    });

    it('names with their year the classes whose name other years repeat', async () => {
      db.reset();
      await openPanel();
      const users = await select('Entrar como');
      await users.open();

      const groups = await users.getOptionGroups();
      const labels = await Promise.all(groups.map((group) => group.getLabelText()));
      expect(new Set(labels).size).toBe(labels.length);
      expect(labels).toContain('Alumnado de 1.º DAW A · 2026/27');
    });

    it('signs in as the chosen user and opens the home of their role from scratch', async () => {
      await openPanel();

      await (await select('Entrar como')).clickOptions({ text: 'Lucía Martín Gómez' });

      expect(db.sessionUserId()).toBe(DAW_STUDENT_IDS[0]);
      expect(openHome).toHaveBeenCalledOnce();
      expect(reload).not.toHaveBeenCalled();
      expect(element().textContent).toContain('lucia.martin@tutoria.test');
    });

    it('shows "Sin sesión" in the selector when nobody is signed in', async () => {
      await openPanel();

      expect(await (await select('Entrar como')).getValueText()).toBe('Sin sesión');
    });

    it('signs out and opens the home, which leads to the login', async () => {
      db.setSession(TEACHER_ID);
      await openPanel();
      expect(await (await select('Entrar como')).getValueText()).toBe('Marta Ibáñez Soler');

      await (await select('Entrar como')).clickOptions({ text: 'Sin sesión' });

      expect(db.sessionUserId()).toBeNull();
      expect(openHome).toHaveBeenCalledOnce();
    });
  });

  describe('simulated network', () => {
    it('marks the current latency and changes it', async () => {
      await openPanel();
      const normal = await loader.getHarness(MatButtonToggleHarness.with({ text: 'Normal' }));
      const none = await loader.getHarness(MatButtonToggleHarness.with({ text: 'Sin espera' }));
      expect(await normal.isChecked()).toBe(true);

      await none.check();

      expect(TestBed.inject(MockNetwork).latency()).toEqual({ min: 0, max: 0 });
      expect(await normal.isChecked()).toBe(false);
    });

    it('marks no latency option when the latency is a custom one', async () => {
      TestBed.inject(MockNetwork).setLatency({ min: 10, max: 20 });
      await openPanel();

      const latency = await loader.getHarness(
        MatButtonToggleGroupHarness.with({ selector: '[aria-label="Latencia"]' }),
      );
      const toggles = await latency.getToggles();
      const checked = await Promise.all(toggles.map((toggle) => toggle.isChecked()));
      expect(checked).toEqual([false, false, false]);
    });

    it('makes the next request fail with the chosen kind of error', async () => {
      const network = TestBed.inject(MockNetwork);
      await openPanel();
      const failure = await select('Fallar la siguiente petición');
      expect(await failure.getValueText()).toBe('No');

      await failure.clickOptions({ text: 'No encontrado' });
      expect(network.failNext()).toBe('not_found');

      await failure.clickOptions({ text: 'Límite de hoy' });
      expect(network.failNext()).toBe('daily_limit');

      await failure.clickOptions({ text: 'No' });
      expect(network.failNext()).toBeNull();
    });

    it('makes it fail only in the conversation of the tutor, chosen before or after the kind', async () => {
      const network = TestBed.inject(MockNetwork);
      await openPanel();
      const failure = await select('Fallar la siguiente petición');
      const scope = await select('Solo en');
      expect(await scope.getValueText()).toBe('Cualquier petición');

      await failure.clickOptions({ text: 'Servicio no disponible' });
      expect(network.failNextOperation()).toBeNull();
      await scope.clickOptions({ text: 'La conversación del tutor' });
      expect(network.failNext()).toBe('unavailable');
      expect(network.failNextOperation()).toBe('conversation');

      await failure.clickOptions({ text: 'No' });
      await scope.clickOptions({ text: 'Cualquier petición' });
      expect(network.failNext()).toBeNull();
      await scope.clickOptions({ text: 'La conversación del tutor' });
      await failure.clickOptions({ text: 'Sin conexión' });
      expect(network.failNext()).toBe('network');
      expect(network.failNextOperation()).toBe('conversation');
    });
  });

  it('makes the proactive tutor fast, to try it in a minute, and back', async () => {
    const proactivity = TestBed.inject(DevProactivity);
    await openPanel();
    const fast = await loader.getHarness(
      MatSlideToggleHarness.with({ label: 'Rápido, para probarlo' }),
    );
    expect(await fast.isChecked()).toBe(false);

    await fast.toggle();
    expect(proactivity.fast()).toBe(true);

    await fast.toggle();
    expect(proactivity.fast()).toBe(false);
  });

  it('resets the mock data and reloads the page', async () => {
    db.update('attempts', () => []);
    await openPanel();
    const reset = await loader.getHarness(MatButtonHarness.with({ text: /Reiniciar datos/ }));

    await reset.click();

    expect(db.tables()).toEqual(SEED);
    expect(reload).toHaveBeenCalledOnce();
  });

  describe('simulated class', () => {
    function button(text: RegExp): Promise<MatButtonHarness> {
      return loader.getHarness(MatButtonHarness.with({ text }));
    }

    afterEach(() => TestBed.inject(ClassSimulator).stop());

    it('asks for a teacher or an administrator', async () => {
      await openPanel();

      expect(element().textContent).toContain('Entra como docente o administración');
      expect(await (await button(/Simular la clase/)).isDisabled()).toBe(true);
      expect(await (await button(/Atascar a un alumno/)).isDisabled()).toBe(true);
    });

    it('starts and stops the class of the live panel, and acts on one student', async () => {
      db.setSession(TEACHER_ID);
      const simulator = TestBed.inject(ClassSimulator);
      const stuckOne = vi.spyOn(simulator, 'stuckOne').mockReturnValue();
      const chatStuckOne = vi.spyOn(simulator, 'chatStuckOne').mockReturnValue();
      const patternOne = vi.spyOn(simulator, 'patternOne').mockReturnValue();
      const start = vi.spyOn(simulator, 'start');
      await openPanel();
      expect(element().textContent).toContain('Alumnos al azar en el grupo de la sesión en vivo.');

      await (await button(/Simular la clase/)).click();
      expect(start).toHaveBeenCalledOnce();
      expect(element().textContent).toMatch(/Simulando 1\.º DAW A · /);

      await (await button(/Parar/)).click();
      expect(simulator.running()).toBe(false);

      await (await button(/Atascar a un alumno/)).click();
      await (await button(/Atascar en el chat/)).click();
      await (await button(/Provocar un patrón/)).click();
      expect(stuckOne).toHaveBeenCalledOnce();
      expect(chatStuckOne).toHaveBeenCalledOnce();
      expect(patternOne).toHaveBeenCalledOnce();
    });

    it('spreads the class over the blocks, also while it runs', async () => {
      db.setSession(TEACHER_ID);
      const simulator = TestBed.inject(ClassSimulator);
      const start = vi.spyOn(simulator, 'start');
      await openPanel();
      const spread = (text: string) => loader.getHarness(MatButtonToggleHarness.with({ text }));
      expect(await (await spread('Un bloque')).isChecked()).toBe(true);

      await (await spread('Dos bloques')).check();
      expect(start).not.toHaveBeenCalled();

      await (await button(/Simular la clase/)).click();
      expect(start.mock.lastCall?.[0].blockIds).toHaveLength(2);
      await (await spread('Cada uno en el suyo')).check();

      expect(start).toHaveBeenCalledTimes(2);
      expect(start.mock.lastCall?.[0].blockIds.length).toBeGreaterThan(2);
      expect(element().textContent).toMatch(/Simulando 1\.º DAW A · \d+ bloques/);
    });

    it('acts on the students of the class running, though the latest block moves', async () => {
      db.setSession(TEACHER_ID);
      const simulator = TestBed.inject(ClassSimulator);
      const stuckOne = vi.spyOn(simulator, 'stuckOne').mockReturnValue();
      const chatStuckOne = vi.spyOn(simulator, 'chatStuckOne').mockReturnValue();
      const patternOne = vi.spyOn(simulator, 'patternOne').mockReturnValue();
      await openPanel();
      await (await button(/Simular la clase/)).click();
      const running = simulator.target();
      vi.spyOn(simulator, 'targetFor').mockReturnValue({
        groupId: 'other',
        blockIds: ['other'],
        label: 'other',
      });

      await (await button(/Atascar a un alumno/)).click();
      await (await button(/Atascar en el chat/)).click();
      await (await button(/Provocar un patrón/)).click();

      expect(stuckOne).toHaveBeenCalledWith(running);
      expect(chatStuckOne).toHaveBeenCalledWith(running);
      expect(patternOne).toHaveBeenCalledWith(running);
    });

    it('does nothing when the session ends with the panel open', async () => {
      db.setSession(TEACHER_ID);
      await openPanel();
      const simulator = TestBed.inject(ClassSimulator);
      const start = vi.spyOn(simulator, 'start');
      const stuckOne = vi.spyOn(simulator, 'stuckOne');
      const chatStuckOne = vi.spyOn(simulator, 'chatStuckOne');
      const patternOne = vi.spyOn(simulator, 'patternOne');
      const component = fixture.componentInstance as unknown as Record<
        string,
        (value?: unknown) => void
      >;
      await (await button(/Simular la clase/)).click();
      start.mockClear();
      db.setSession(null);

      component['setSpread']('two_blocks');
      component['toggleSimulation']();
      component['toggleSimulation']();
      component['stuckOne']();
      component['chatStuckOne']();
      component['patternOne']();

      expect(start).not.toHaveBeenCalled();
      expect(stuckOne).not.toHaveBeenCalled();
      expect(chatStuckOne).not.toHaveBeenCalled();
      expect(patternOne).not.toHaveBeenCalled();
    });

    it('stops the class when the data are reset', async () => {
      db.setSession(TEACHER_ID);
      await openPanel();
      await (await button(/Simular la clase/)).click();

      await (await button(/Reiniciar datos/)).click();

      expect(TestBed.inject(ClassSimulator).running()).toBe(false);
    });
  });

  describe('latest events', () => {
    function items(): string[] {
      return [...element().querySelectorAll('ol li')].map((li) =>
        (li.textContent ?? '').replace(/\s+/g, ' ').trim(),
      );
    }

    it('shows the eight most recent events with the student and the time', async () => {
      await openPanel();

      const latest = [...SEED.events].sort((a, b) => b.timestamp.localeCompare(a.timestamp))[0];
      const attempt = SEED.attempts.find((a) => a.id === latest.attemptId);
      const student = SEED.users.find((u) => u.id === attempt?.userId);
      expect(items()).toHaveLength(8);
      expect(items()[0]).toContain(student!.name);
      expect(element().querySelector('ol time')?.getAttribute('datetime')).toBe(latest.timestamp);
    });

    it('shows new events as they arrive, even for an unknown attempt', async () => {
      await openPanel();

      db.update('events', (events) => [
        ...events,
        {
          id: 'new',
          attemptId: 'missing',
          type: 'paste',
          timestamp: '2026-12-01T10:00:00.000Z',
          detail: { length: 12 },
        },
      ]);
      await fixture.whenStable();

      expect(items()[0]).toMatch(
        /^Pegado de 12 caracteres · Intento desconocido 01\/12 \d\d:00:00$/,
      );
    });

    it('says when there are no events', async () => {
      db.update('events', () => []);
      await openPanel();

      expect(items()).toEqual(['Todavía no hay eventos.']);
    });
  });
});
