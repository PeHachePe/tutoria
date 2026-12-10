import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { SpeechLoader } from '../../core/speech/speech-loader';
import { FakeSpeechService } from '../../core/speech/speech-testing';
import type { BenchMode, BenchResult } from './echo-bench';
import { EchoBench } from './echo-bench';
import { EchoBenchPage, MODE_NAMES, STUDENT_SENTENCE, TUTOR_SENTENCE } from './echo-bench-page';

function result(mode: BenchMode, more: Partial<BenchResult> = {}): BenchResult {
  return {
    mode,
    transcript: '',
    silenceDb: -60.4,
    speakingDb: -58.6,
    voiceDetected: false,
    openMs: 120,
    error: null,
    ...more,
  };
}

describe('EchoBenchPage', () => {
  let fake: FakeSpeechService;
  let bench: {
    userAgent: string;
    standardRecognition: boolean;
    readsTracks: boolean;
    callUsesTracks: boolean;
    modes: BenchMode[];
    trial: ReturnType<typeof vi.fn>;
  };
  /** What each trial gives, by its mode. */
  let results: Partial<Record<BenchMode, BenchResult>>;

  async function renderPage(load: () => Promise<unknown> = () => Promise.resolve(fake)) {
    const user = userEvent.setup();
    const view = await render(EchoBenchPage, {
      providers: [{ provide: SpeechLoader, useValue: { load } }],
      componentProviders: [{ provide: EchoBench, useValue: bench }],
    });
    await view.fixture.whenStable();
    return { ...view, user };
  }

  function start(): HTMLElement {
    return screen.getByRole('button', { name: /Empezar la prueba/ });
  }

  function rows(): string[][] {
    return within(screen.getByRole('table'))
      .getAllByRole('row')
      .slice(1)
      .map((row) => [...row.children].map((cell) => cell.textContent?.trim() ?? ''));
  }

  beforeEach(() => {
    fake = new FakeSpeechService();
    fake.voiceList = [
      { id: 'helena', name: 'Helena', lang: 'es-ES' },
      { id: 'alvaro', name: 'Álvaro', lang: 'es-ES', local: false },
    ];
    results = {};
    bench = {
      userAgent: 'Chrome/158',
      standardRecognition: true,
      readsTracks: true,
      callUsesTracks: true,
      modes: ['recognition', 'all'],
      trial: vi.fn(async (mode: BenchMode, speak: () => Promise<unknown>) => {
        await speak();
        return results[mode] ?? result(mode);
      }),
    };
  });

  it('says what this browser does', async () => {
    await renderPage();
    expect(screen.getByRole('heading', { name: 'Banco de eco' })).toBeTruthy();
    const browser = screen.getByRole('region', { name: 'Este navegador' });
    expect(browser.textContent).toContain('Chrome/158');
    expect(browser.textContent).toContain('la llamada lo usa: sí');
    expect(browser.textContent).not.toContain('Edge acepta');
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('explains Edge, which takes a track and transcribes nothing', async () => {
    bench.callUsesTracks = false;
    bench.standardRecognition = false;
    await renderPage();
    expect(screen.getByRole('region', { name: 'Este navegador' }).textContent).toContain(
      'Edge acepta la pista',
    );
  });

  it('only tries the microphone of the recognition where it cannot read tracks', async () => {
    bench.readsTracks = false;
    bench.callUsesTracks = false;
    await renderPage();
    expect(screen.getByRole('region', { name: 'Este navegador' }).textContent).toContain(
      'solo se prueba ese modo',
    );
  });

  it('runs each mode with the voice chosen, and shows what each heard', async () => {
    results.recognition = result('recognition', {
      transcript: TUTOR_SENTENCE,
      silenceDb: null,
      speakingDb: null,
      voiceDetected: null,
      openMs: null,
    });
    results.all = result('all', { voiceDetected: true });
    const { user } = await renderPage();
    await user.click(screen.getByRole('combobox', { name: 'Voz del tutor' }));
    await user.click(screen.getByRole('option', { name: 'Álvaro · de red' }));
    await user.click(start());
    await vi.waitFor(() => expect(fake.spoken).toHaveLength(1));
    expect(screen.getByText(`Probando: ${MODE_NAMES.recognition}`)).toBeTruthy();
    expect(screen.queryByText(/Ahora di/)).toBeNull();
    expect(start().hasAttribute('disabled')).toBe(true);
    expect(fake.spoken[0]).toEqual({
      sentence: TUTOR_SENTENCE,
      options: { voiceId: 'alvaro', rate: 'normal' },
    });
    fake.finish();
    await vi.waitFor(() => expect(fake.spoken).toHaveLength(2));
    fake.finish();
    await vi.waitFor(() => expect(start().hasAttribute('disabled')).toBe(false));
    expect(rows()).toEqual([
      [MODE_NAMES.recognition, '100 %', '—', '—', '—', '—', '—', TUTOR_SENTENCE],
      [MODE_NAMES.all, '0 %', '—', '-60 dB', '-59 dB', 'sí', '120 ms', '(nada)'],
    ]);
  });

  it('asks the student to speak over the tutor, and measures it', async () => {
    results.all = result('all', { transcript: STUDENT_SENTENCE, voiceDetected: false });
    results.recognition = result('recognition', { error: 'not-allowed' });
    const { user } = await renderPage();
    await user.click(screen.getByRole('checkbox', { name: /Hablaré yo también/ }));
    await user.click(start());
    await vi.waitFor(() =>
      expect(screen.getByText(`Ahora di: «${STUDENT_SENTENCE}»`)).toBeTruthy(),
    );
    fake.fail();
    await vi.waitFor(() => expect(fake.spoken).toHaveLength(2));
    fake.finish();
    await vi.waitFor(() => expect(rows()).toHaveLength(2));
    expect(rows()[0]).toEqual([
      MODE_NAMES.recognition,
      '—',
      '—',
      '-60 dB',
      '-59 dB',
      'no',
      '120 ms',
      'Error: not-allowed',
    ]);
    expect(rows()[1][2]).toBe('100 %');
  });

  it('copies the results as a Markdown table, and clears them', async () => {
    const { user } = await renderPage();
    await user.click(start());
    await vi.waitFor(() => expect(fake.spoken).toHaveLength(1));
    fake.finish();
    await vi.waitFor(() => expect(fake.spoken).toHaveLength(2));
    fake.finish();
    await vi.waitFor(() => expect(rows()).toHaveLength(2));
    await user.click(screen.getByRole('button', { name: /Copiar resultados/ }));
    const copied = await navigator.clipboard.readText();
    expect(copied).toContain('- Navegador: Chrome/158');
    expect(copied).toContain('la llamada lo usa: sí');
    expect(copied).toContain('- Voz: Helena · del sistema');
    expect(copied).toContain(
      `| ${MODE_NAMES.all} | 0 % | — | -60 dB | -59 dB | no | 120 ms | (nada) |`,
    );
    expect(screen.getByRole('button', { name: /Copiados/ })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Borrar los resultados' }));
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('says in the table copied what this browser cannot do', async () => {
    bench.standardRecognition = false;
    bench.readsTracks = false;
    bench.callUsesTracks = false;
    bench.modes = ['recognition'];
    const { user } = await renderPage();
    await user.click(start());
    await vi.waitFor(() => expect(fake.spoken).toHaveLength(1));
    fake.finish();
    await vi.waitFor(() => expect(rows()).toHaveLength(1));
    await user.click(screen.getByRole('button', { name: /Copiar resultados/ }));
    expect(await navigator.clipboard.readText()).toContain(
      'Reconocimiento estándar: no · start(audioTrack): no · la llamada lo usa: no',
    );
  });

  it('cannot start without a voice', async () => {
    const { user, fixture } = await renderPage(() => Promise.reject(new Error('offline')));
    // Not even from code: the button is disabled
    await (fixture.componentInstance as unknown as { run(): Promise<void> }).run();
    expect(start().hasAttribute('disabled')).toBe(true);
    await user.click(screen.getByRole('checkbox', { name: /Hablaré yo también/ }));
    expect(bench.trial).not.toHaveBeenCalled();
  });
});
