import { BreakpointObserver } from '@angular/cdk/layout';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { of } from 'rxjs';

import { FakeAuthService, userWith } from '../../auth/auth-testing';
import { AuthService } from '../../data/auth-service';
import { AuthStore } from '../../auth/auth-store';
import { LanguageService } from '../../core/i18n/language-service';
import { CallSounds } from '../../core/speech/call-sounds';
import { FakeSpeechService, provideFakeSpeech } from '../../core/speech/speech-testing';
import { ThemeService } from '../../core/theme-service';
import { ChangePassword } from '../../shared/change-password/change-password';
import { MASCOT_ACCESSORIES } from '../../shared/mascot/mascot-accessories';
import { NARROW_SETTINGS_QUERY, sampleReaction, SettingsPage } from './settings-page';
import { TutorStore } from '../workspace/tutor-store';
import { SettingsStore } from './settings-store';

describe('SettingsPage', () => {
  const setLocale = vi.fn();
  const openChangePassword = vi.fn();
  let fake: FakeSpeechService;

  beforeEach(() => {
    fake = new FakeSpeechService();
    fake.voiceList = [
      { id: 'monica', name: 'Mónica', lang: 'es-ES' },
      { id: 'jorge', name: 'Jorge', lang: 'es-MX' },
      { id: 'eddy', name: 'Eddy (español (España))', lang: 'es-ES' },
    ];
  });

  async function renderPage({ narrow = false } = {}) {
    const view = await render(SettingsPage, {
      providers: [
        provideRouter([]),
        {
          provide: BreakpointObserver,
          useValue: {
            observe: (query: string) =>
              of({ matches: query === NARROW_SETTINGS_QUERY && narrow, breakpoints: {} }),
          },
        },
        provideFakeSpeech(fake),
        {
          provide: AuthStore,
          useValue: { userId: signal('u1'), user: signal({ ...userWith('student'), id: 'u1' }) },
        },
        { provide: ChangePassword, useValue: { open: openChangePassword } },
        // The privacy of the conversation has its own tests (mascot-conversation.spec.ts)
        { provide: TutorStore, useValue: { clearConversation: vi.fn() } },
        { provide: AuthService, useValue: new FakeAuthService() },
        { provide: LanguageService, useValue: { locale: 'es', setLocale } },
        {
          provide: MASCOT_ACCESSORIES,
          useFactory: () => {
            const settings = TestBed.inject(SettingsStore);
            return {
              headset: settings.mascotHeadset,
              bowTie: settings.mascotBowTie,
              boneCursor: settings.mascotBoneCursor,
            };
          },
        },
      ],
    });
    return {
      user: userEvent.setup(),
      settings: TestBed.inject(SettingsStore),
      fixture: view.fixture,
    };
  }

  const group = (name: string) => screen.getByRole('radiogroup', { name });

  it('stacks the choices that do not fit across a narrow screen (7.1d)', async () => {
    await renderPage({ narrow: true });

    // Material draws a vertical group with this class: the only trace of it in the DOM
    expect(group('Tema').classList).toContain('mat-button-toggle-vertical');
    expect(group('Reacciones del tutor').classList).toContain('mat-button-toggle-vertical');
    expect(group('Idioma').classList).not.toContain('mat-button-toggle-vertical');
  });

  it('keeps them side by side on a wider screen', async () => {
    await renderPage();

    expect(group('Tema').classList).not.toContain('mat-button-toggle-vertical');
  });

  const option = (groupName: string, name: string) =>
    within(group(groupName)).getByRole('radio', { name: new RegExp(name) });

  afterEach(() => {
    localStorage.clear();
    setLocale.mockReset();
  });

  it('chooses the colour palette, each with its sample and its name (7.3)', async () => {
    const { user } = await renderPage();
    const theme = TestBed.inject(ThemeService);
    const colors = within(group('Color')).getAllByRole('radio');

    expect(colors.map((color) => color.textContent?.trim())).toEqual([
      'Verde',
      'Azul',
      'Violeta',
      'Teja',
    ]);
    expect(colors[0].querySelector('.swatch-green')).toBeTruthy();
    expect(option('Color', 'Verde').ariaChecked).toBe('true');

    await user.click(option('Color', 'Azul'));

    expect(theme.palette()).toBe('blue');
    expect(option('Color', 'Azul').ariaChecked).toBe('true');
    // On a phone only the samples show: the name of the chosen one goes by the heading
    expect(screen.getByText('Azul', { selector: '[aria-hidden="true"]' })).toBeTruthy();
    document.documentElement.removeAttribute('data-palette');
  });

  it('changes the theme and the language', async () => {
    const { user } = await renderPage();
    const theme = TestBed.inject(ThemeService);

    await user.click(option('Tema', 'Oscuro'));
    expect(theme.mode()).toBe('dark');
    expect(option('Tema', 'Oscuro').ariaChecked).toBe('true');

    expect(option('Idioma', 'Español').ariaChecked).toBe('true');
    await user.click(option('Idioma', 'Català'));
    expect(setLocale).toHaveBeenCalledWith('ca');
  });

  it('chooses how the reactions show, explains each mode and turns the rest off without them', async () => {
    const { user, settings } = await renderPage();
    const emojis = screen.getByRole('switch', { name: 'Emojis animados' });

    expect(screen.getByText('Emojis, confeti y efectos de 2 a 3 segundos.')).toBeTruthy();
    await user.click(emojis);
    expect(settings.reactionEmojis()).toBe(false);

    await user.click(option('Reacciones del tutor', 'Desactivadas'));
    expect(settings.reactions()).toBe('off');
    expect(screen.getByText('El tutor responde sin reacciones.')).toBeTruthy();
    expect(emojis.hasAttribute('disabled')).toBe(true);
    expect(
      screen.getByRole('button', { name: 'Probar una reacción' }).hasAttribute('disabled'),
    ).toBe(true);
  });

  it('plays sample reactions, one after another, and says the tutor picks the intensity', async () => {
    const { user } = await renderPage();
    const overlay = document.querySelector('app-reaction-overlay') as HTMLElement;
    const tryIt = screen.getByRole('button', { name: 'Probar una reacción' });

    await user.click(tryIt);
    await user.click(tryIt);

    expect(overlay.childElementCount).toBeGreaterThan(0);
    expect(tryIt.getAttribute('aria-describedby')).toBe('settings-try-hint');
    expect(document.getElementById('settings-try-hint')?.textContent).toContain('intensidad');
  });

  it('goes through every intensity, each with another cheerful reaction', () => {
    const tries = [0, 1, 2, 3].map(sampleReaction);

    expect(tries.map((sample) => sample.intensity)).toEqual([1, 2, 3, 1]);
    expect(new Set(tries.map((sample) => sample.kind)).size).toBe(4);
  });

  it('dresses the mascot, and the preview shows it at once', async () => {
    const { user, settings } = await renderPage();

    await user.click(screen.getByRole('switch', { name: 'Auriculares con micro' }));
    await user.click(screen.getByRole('switch', { name: 'Pajarita de cuadros' }));
    await user.click(screen.getByRole('switch', { name: 'Puntero de hueso al pasar por encima' }));

    expect(settings.mascotHeadset()).toBe(false);
    expect(settings.mascotBowTie()).toBe(false);
    expect(settings.mascotBoneCursor()).toBe(false);
    // The drawing is decorative: its accessories carry a data-testid (4.8)
    expect(screen.queryByTestId('mascot-headset')).toBeNull();
    expect(screen.queryByTestId('mascot-bow-tie')).toBeNull();
    expect(document.querySelector('app-mascot')?.classList).not.toContain('mascot-bone');
  });

  it('lets the student hide the mascot outside the exercises (7.4k)', async () => {
    const { user, settings } = await renderPage();

    await user.click(
      screen.getByRole('switch', { name: 'Mostrar la mascota fuera de los ejercicios' }),
    );
    expect(settings.mascotEverywhere()).toBe(false);
  });

  it('lets the student turn the proactive tutor off', async () => {
    const { user, settings } = await renderPage();

    await user.click(screen.getByRole('switch', { name: /por iniciativa propia/ }));
    expect(settings.proactive()).toBe(false);
  });

  describe('voice', () => {
    async function turnVoiceOn() {
      const page = await renderPage();
      const toggle = screen.getByRole('switch', { name: 'Hablar con el tutor por voz' });
      expect(toggle.getAttribute('aria-describedby')).toContain('settings-voice-hint');
      await page.user.click(toggle);
      await screen.findByRole('radiogroup', { name: 'Voz del tutor' });
      return { ...page, toggle };
    }

    it('shows its controls when turned on, without moving the focus, with the most natural voice', async () => {
      expect(screen.queryByRole('region', { name: 'Voz' })).toBeNull();
      const { settings, toggle } = await turnVoiceOn();
      expect(settings.voice()).toBe(true);
      // In a card of their own, so the tutor stays as high as the reactions beside it (7.0a)
      const voiceCard = screen.getByRole('region', { name: 'Voz' });
      expect(within(voiceCard).getByRole('radiogroup', { name: 'Voz del tutor' })).toBeTruthy();
      expect(
        within(screen.getByRole('region', { name: 'Tutor' })).queryByRole('radiogroup'),
      ).toBeNull();
      expect(document.activeElement).toBe(toggle);
      expect(screen.getByText(/la que suena más natural en tu navegador/)).toBeTruthy();
      const voices = within(group('Voz del tutor')).getAllByRole('radio');
      expect(voices.map((voice) => (voice as HTMLInputElement).checked)).toEqual([true, false]);
      expect(screen.getByText(/¿Suenan robóticas\?/)).toBeTruthy();
      expect(screen.getByRole('radio', { name: /Jorge · México/ })).toBeTruthy();
      expect(screen.getByText(/Si usas un lector de pantalla/)).toBeTruthy();
      expect(
        screen.getByText('Podrás escucharle, dictarle y llamarle. Nunca se graba el audio.'),
      ).toBeTruthy();
    });

    it('says it is looking for the voices', async () => {
      const { user } = await renderPage();
      await user.click(screen.getByRole('switch', { name: 'Hablar con el tutor por voz' }));
      expect(screen.getByText('Buscando las voces de tu navegador…')).toBeTruthy();
    });

    it('saves the chosen voice and tries it', async () => {
      const { user, settings } = await turnVoiceOn();
      await user.click(option('Voz del tutor', 'Jorge'));
      expect(settings.tutorVoice()).toBe('jorge');
      expect(fake.spoken.at(-1)?.options.voiceId).toBe('jorge');
      expect(screen.queryByText(/la que suena más natural/)).toBeNull();
    });

    it('shows a robotic voice if the student chose it', async () => {
      const { user, settings } = await renderPage();
      settings.setTutorVoice('eddy');
      await user.click(screen.getByRole('switch', { name: 'Hablar con el tutor por voz' }));
      expect(await screen.findByRole('radio', { name: /Eddy/ })).toBeTruthy();
      expect(screen.queryByRole('button', { name: /Ver todas las voces/ })).toBeNull();
    });

    it('hides the robotic voices until asked for, unless it is the chosen one', async () => {
      const { user, settings } = await turnVoiceOn();
      expect(screen.queryByRole('radio', { name: /Eddy/ })).toBeNull();
      await user.click(screen.getByRole('button', { name: 'Ver todas las voces (1 más)' }));
      await user.click(option('Voz del tutor', 'Eddy'));
      expect(settings.tutorVoice()).toBe('eddy');
      expect(screen.queryByRole('button', { name: /Ver todas las voces/ })).toBeNull();
    });

    it('tries a voice with the chosen speed', async () => {
      const { user, settings } = await turnVoiceOn();
      await user.click(option('Velocidad', 'Rápida'));
      expect(settings.speechRate()).toBe('fast');
      await user.click(screen.getByRole('button', { name: 'Probar la voz Jorge' }));
      expect(fake.spoken.at(-1)).toEqual({
        sentence: 'Hola, soy tu tutor. ¿Seguimos con el ejercicio?',
        options: { voiceId: 'jorge', rate: 'fast' },
      });
      const stops = fake.stops;
      await user.click(screen.getByRole('button', { name: 'Parar la prueba de la voz Jorge' }));
      expect(fake.stops).toBe(stops + 1);
      expect(screen.getByRole('button', { name: 'Probar la voz Jorge' })).toBeTruthy();
    });

    it('silences a voice being tried when leaving the settings, and nothing else', async () => {
      const { user, fixture } = await turnVoiceOn();
      await user.click(screen.getByRole('button', { name: 'Probar la voz Jorge' }));
      const stops = fake.stops;
      fixture.destroy();
      expect(fake.stops).toBe(stops + 1);
    });

    it('silences nothing when leaving the settings in silence', async () => {
      const { fixture } = await turnVoiceOn();
      const stops = fake.stops;
      fixture.destroy();
      expect(fake.stops).toBe(stops);
    });

    it('says when the browser has no voices of the language', async () => {
      fake.voiceList = [{ id: 'alex', name: 'Alex', lang: 'en-US' }];
      const { user } = await renderPage();
      await user.click(screen.getByRole('switch', { name: 'Hablar con el tutor por voz' }));
      expect(
        await screen.findByText('Tu navegador no tiene voces en español: el tutor te escribirá.'),
      ).toBeTruthy();
    });

    it('saves reading the answers aloud', async () => {
      const { user, settings } = await turnVoiceOn();
      const readAloud = screen.getByRole('switch', { name: 'Leer las respuestas en voz alta' });
      expect(readAloud.getAttribute('aria-describedby')).toBe('settings-read-aloud-hint');
      await user.click(readAloud);
      expect(settings.readAloud()).toBe(true);
    });

    it('saves interrupting the tutor by speaking, where a call can listen', async () => {
      const { user, settings } = await turnVoiceOn();
      const interrupt = await screen.findByRole('switch', {
        name: 'Interrumpir al tutor hablando',
      });
      expect(interrupt.getAttribute('aria-describedby')).toBe('settings-interrupt-hint');
      expect(screen.getByText(/también con altavoces/)).toBeTruthy();
      await user.click(interrupt);
      expect(settings.interruptBySpeaking()).toBe(true);
    });

    it('saves whether Control alone interrupts the tutor, on by default (7.4m)', async () => {
      const { user, settings } = await turnVoiceOn();
      const control = await screen.findByRole('switch', {
        name: 'Interrumpir al tutor con la tecla Control',
      });
      expect(control.getAttribute('aria-checked')).toBe('true');
      expect(control.getAttribute('aria-describedby')).toBe('settings-control-hint');
      expect(screen.getByText(/pulsar y soltar Control lo calla/)).toBeTruthy();
      await user.click(control);
      expect(settings.controlInterrupts()).toBe(false);
    });

    it('chooses the ring of a call, which sounds once, as «Probar el tono» does (7.4n7a)', async () => {
      const { user, settings } = await turnVoiceOn();
      const sample = vi.spyOn(TestBed.inject(CallSounds), 'sample');
      const ring = await screen.findByRole('radiogroup', { name: 'Tono de llamada' });
      expect(ring.getAttribute('aria-describedby')).toBe('settings-ring-hint');
      const trill = within(ring).getByRole('radio', { name: 'Trino' });
      expect(trill.getAttribute('aria-checked')).toBe('true');
      await user.click(within(ring).getByRole('radio', { name: 'Melodía' }));
      expect(settings.ringStyle()).toBe('melody');
      expect(sample).toHaveBeenLastCalledWith('melody');
      await user.click(screen.getByRole('button', { name: 'Probar el tono' }));
      expect(sample).toHaveBeenCalledTimes(2);
    });

    it('strikes through what a call needs where the browser cannot recognise, saying why (D-163)', async () => {
      fake.place = 'none';
      const { user, settings } = await turnVoiceOn();
      const why = 'Tu navegador no reconoce la voz. Prueba con Chrome, Edge o Safari.';
      const interrupt = await screen.findByRole('switch', {
        name: 'Interrumpir al tutor hablando',
      });
      expect(interrupt.getAttribute('aria-disabled')).toBe('true');
      expect(screen.getByText('Interrumpir al tutor hablando').classList).toContain('line-through');
      expect(document.getElementById('settings-interrupt-hint')?.textContent?.trim()).toBe(why);
      expect(document.getElementById('settings-control-hint')?.textContent?.trim()).toBe(why);
      expect(document.getElementById('settings-ring-hint')?.textContent?.trim()).toBe(why);
      await user.click(interrupt);
      expect(settings.interruptBySpeaking()).toBe(false);

      const sample = vi.spyOn(TestBed.inject(CallSounds), 'sample');
      const probar = screen.getByRole('button', { name: 'Probar el tono' });
      expect(probar.getAttribute('aria-disabled')).toBe('true');
      await user.click(probar);
      expect(sample).not.toHaveBeenCalled();
    });

    it('folds, silences the tutor and keeps the choice when turned off', async () => {
      const { user, settings, toggle } = await turnVoiceOn();
      await user.click(option('Voz del tutor', 'Jorge'));
      const stops = fake.stops;
      await user.click(toggle);
      expect(settings.voice()).toBe(false);
      expect(fake.stops).toBe(stops + 1);
      expect(screen.queryByRole('radiogroup', { name: 'Voz del tutor' })).toBeNull();
      expect(settings.tutorVoice()).toBe('jorge');
    });

    it.each([
      ['device', 'En este equipo: el audio no sale de él.'],
      ['server', 'En el servicio de tu navegador, que recibe el audio para transcribirlo.'],
      ['downloadable', 'En el servicio de tu navegador, que recibe el audio para transcribirlo.'],
      ['none', 'Tu navegador no reconoce la voz: puedes escuchar al tutor y escribirle.'],
    ] as const)('says where it transcribes the voice in %s', async (place, text) => {
      fake.place = place;
      const { settings } = await turnVoiceOn();
      expect(
        await screen.findByRole('heading', { name: 'Dónde se transcribe tu voz' }),
      ).toBeTruthy();
      expect(screen.getByText(text)).toBeTruthy();
      expect(settings.voice()).toBe(true);
      expect(!!screen.queryByRole('button', { name: /Reconocer la voz en este equipo/ })).toBe(
        place === 'downloadable',
      );
    });

    it('downloads the language pack to recognise on the device', async () => {
      fake.place = 'downloadable';
      const { user } = await turnVoiceOn();
      let finish: (installed: boolean) => void = () => undefined;
      vi.spyOn(fake, 'installRecognition').mockImplementation(
        () =>
          new Promise((resolve) => {
            finish = (installed) => {
              fake.place = 'device';
              resolve(installed);
            };
          }),
      );
      const install = await screen.findByRole('button', {
        name: /Reconocer la voz en este equipo/,
      });
      // Said before the click: it is a download (7.4m)
      expect(
        screen.getByText('Descarga una sola vez un paquete de idioma de varios MB.'),
      ).toBeTruthy();
      await user.click(install);
      const downloading = screen.getByRole('button', { name: /Descargando…/ });
      expect(downloading.getAttribute('aria-disabled')).toBe('true');
      expect(document.activeElement).toBe(downloading);

      finish(true);
      expect(await screen.findByText('En este equipo: el audio no sale de él.')).toBeTruthy();
      expect(screen.queryByRole('button', { name: /Descargando…/ })).toBeNull();
      // The button went: the focus is on the heading of the line, not lost
      await vi.waitFor(() =>
        expect(document.activeElement).toBe(
          screen.getByRole('heading', { name: 'Dónde se transcribe tu voz' }),
        ),
      );
    });
  });

  it('leads to the registered data, and asks for the deletion of the data from here too', async () => {
    await renderPage();

    const privacy = within(screen.getByRole('region', { name: 'Privacidad' }));
    expect(
      privacy.getByRole('link', { name: /Ver los datos registrados/ }).getAttribute('href'),
    ).toBe('/alumno/datos');
    expect(
      await privacy.findByRole('button', { name: 'Solicitar la baja de mis datos' }),
    ).toBeTruthy();
  });

  it('says which account it is and changes its password (7.4h2)', async () => {
    const { user } = await renderPage();

    const account = within(screen.getByRole('region', { name: 'Cuenta' }));
    expect(account.getByText(/Entras con student@tutoria\.test\./)).toBeTruthy();
    await user.click(account.getByRole('button', { name: 'Cambiar la contraseña' }));

    expect(openChangePassword).toHaveBeenCalled();
  });

  it('leaves the email empty without a user', async () => {
    TestBed.overrideProvider(AuthStore, {
      useValue: { userId: signal(undefined), user: signal(null) },
    });
    await renderPage();

    expect(screen.getByText(/Entras con \./)).toBeTruthy();
  });
});
