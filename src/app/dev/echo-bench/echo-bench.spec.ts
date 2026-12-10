import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ECHO_CANCELLED_AUDIO } from '../../core/speech/web-speech-service';
import { BENCH_TIMES, EchoBench } from './echo-bench';

/** The tutor speaks for this long in a trial. */
const SPEAKS_MS = 500;

/** A recognition that rejects a dead track, as Chrome, and gives what the test says it heard. */
class FakeRecognition {
  static readonly made: FakeRecognition[] = [];
  static failsToStart: unknown = null;
  lang = '';
  continuous = false;
  interimResults = false;
  onresult: ((event: object) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;
  readonly tracks: (MediaStreamTrack | undefined)[] = [];
  /** Whether it ends when stopped. */
  ends = true;
  constructor() {
    FakeRecognition.made.push(this);
  }
  start(track?: MediaStreamTrack): void {
    if (track?.readyState === 'ended') throw new DOMException('Not live', 'InvalidStateError');
    if (FakeRecognition.failsToStart) throw FakeRecognition.failsToStart;
    this.tracks.push(track);
  }
  stop(): void {
    if (this.ends) this.onend?.();
  }
  abort(): void {
    this.onend?.();
  }
  /** Gives the results: each sentence with whether it is final. */
  hear(...results: [string, boolean][]): void {
    this.onresult?.({
      results: results.map(([transcript, isFinal]) => Object.assign([{ transcript }], { isFinal })),
    });
  }
}

const deadTrack = { readyState: 'ended', stop: () => undefined };

describe('EchoBench', () => {
  let getUserMedia: ReturnType<typeof vi.fn>;
  let liveTrack: { readyState: string; stop: ReturnType<typeof vi.fn> };
  let amplitude: number;
  let closed: number;

  class FakeContext {
    createAnalyser() {
      return {
        fftSize: 4,
        getFloatTimeDomainData: (samples: Float32Array) => samples.fill(amplitude),
      };
    }
    createMediaStreamSource() {
      return { connect: () => undefined };
    }
    close() {
      closed++;
      return Promise.resolve();
    }
  }

  function setup(window: object): EchoBench {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [EchoBench, { provide: DOCUMENT, useValue: { defaultView: window } }],
    });
    return TestBed.inject(EchoBench);
  }

  function chrome(more: object = {}): object {
    return {
      SpeechRecognition: FakeRecognition,
      AudioContext: FakeContext,
      document: {
        createElement: () => ({ captureStream: () => ({ getVideoTracks: () => [deadTrack] }) }),
      },
      navigator: { userAgent: 'Chrome/158', mediaDevices: { getUserMedia } },
      ...more,
    };
  }

  /** The tutor speaks, a little louder than the silence, for a while. */
  function speaking(level = 0.002): () => Promise<void> {
    return () => {
      amplitude = level;
      return new Promise((resolve) => setTimeout(resolve, SPEAKS_MS));
    };
  }

  /** A trial to its end. */
  async function trial(bench: EchoBench, mode: Parameters<EchoBench['trial']>[0]) {
    const made = FakeRecognition.made.length;
    const result = bench.trial(mode, speaking());
    await vi.advanceTimersByTimeAsync(BENCH_TIMES.silenceMs + BENCH_TIMES.sampleMs);
    const recognition = FakeRecognition.made[made];
    await vi.advanceTimersByTimeAsync(SPEAKS_MS + BENCH_TIMES.tailMs + BENCH_TIMES.endMs);
    return { result: await result, recognition };
  }

  beforeEach(() => {
    FakeRecognition.made.length = 0;
    FakeRecognition.failsToStart = null;
    liveTrack = { readyState: 'live', stop: vi.fn() };
    getUserMedia = vi.fn(() =>
      Promise.resolve({ getAudioTracks: () => [liveTrack], getTracks: () => [liveTrack] }),
    );
    amplitude = 0.001;
    closed = 0;
    vi.useFakeTimers();
  });

  afterEach(() => vi.useRealTimers());

  it('knows what the browser can try', () => {
    const bench = setup(chrome());
    expect(bench.readsTracks).toBe(true);
    expect(bench.callUsesTracks).toBe(true);
    expect(bench.standardRecognition).toBe(true);
    expect(bench.userAgent).toBe('Chrome/158');
    expect(bench.modes).toEqual(['recognition', 'raw', 'cancelled', 'all']);

    const edge = setup(
      chrome({ navigator: { userAgent: 'Chrome/158 Edg/158', mediaDevices: {} } }),
    );
    expect(edge.readsTracks).toBe(true);
    expect(edge.callUsesTracks).toBe(false);

    const prefixed = setup({ webkitSpeechRecognition: FakeRecognition });
    expect(prefixed.readsTracks).toBe(false);
    expect(prefixed.standardRecognition).toBe(false);
    expect(prefixed.userAgent).toBe('');
    expect(prefixed.modes).toEqual(['recognition']);
  });

  it('cannot try without recognition', async () => {
    const result = await setup({}).trial('recognition', vi.fn());
    expect(result.error).toBe('Sin reconocimiento de voz');
    expect(result.transcript).toBe('');
  });

  it('listens with the microphone of the recognition, all it transcribes', async () => {
    const bench = setup(chrome());
    const made = FakeRecognition.made.length;
    const speak = vi.fn();
    const result = bench.trial('recognition', async () => speak());
    await vi.advanceTimersByTimeAsync(BENCH_TIMES.silenceMs);
    const recognition = FakeRecognition.made[made];
    expect(recognition.lang).toBe('es-ES');
    expect(recognition.tracks).toEqual([undefined]);
    expect(speak).toHaveBeenCalled();
    recognition.hear(['fíjate en', true], ['qué devuelve', false]);
    // A result with no alternatives adds nothing
    recognition.onresult?.({ results: [Object.assign([], { isFinal: true })] });
    recognition.hear(['fíjate en', true], ['qué devuelve', false]);
    recognition.onerror?.({ error: 'no-speech' });
    recognition.onerror?.({ error: 'network' });
    await vi.advanceTimersByTimeAsync(BENCH_TIMES.tailMs);
    expect(await result).toEqual({
      mode: 'recognition',
      transcript: 'fíjate en qué devuelve',
      silenceDb: null,
      speakingDb: null,
      voiceDetected: null,
      openMs: null,
      error: 'network',
    });
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it.each([
    ['raw', { ...ECHO_CANCELLED_AUDIO.page, echoCancellation: false }],
    ['cancelled', ECHO_CANCELLED_AUDIO.page],
    ['all', ECHO_CANCELLED_AUDIO.system],
  ] as const)('opens the microphone for %s, measuring its level', async (mode, audio) => {
    const bench = setup(chrome());
    const { result, recognition } = await trial(bench, mode);
    expect(getUserMedia).toHaveBeenCalledWith({ audio });
    expect(recognition.tracks).toEqual([liveTrack]);
    expect(result.silenceDb).toBeCloseTo(-60, 0);
    expect(result.speakingDb).toBeCloseTo(-54, 0);
    expect(result.voiceDetected).toBe(false);
    expect(result.openMs).toBe(0);
    expect(result.transcript).toBe('');
    expect(liveTrack.stop).toHaveBeenCalled();
    expect(closed).toBe(1);
  });

  it('tells a voice over the tutor, and waits no longer for a recognition that does not end', async () => {
    const bench = setup(chrome());
    const made = FakeRecognition.made.length;
    const result = bench.trial('all', speaking(0.1));
    await vi.advanceTimersByTimeAsync(BENCH_TIMES.sampleMs);
    FakeRecognition.made[made].ends = false;
    await vi.advanceTimersByTimeAsync(BENCH_TIMES.silenceMs + SPEAKS_MS + BENCH_TIMES.tailMs);
    let done = false;
    void result.then(() => (done = true));
    await vi.advanceTimersByTimeAsync(BENCH_TIMES.endMs - BENCH_TIMES.sampleMs * 2);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(BENCH_TIMES.sampleMs * 2);
    expect((await result).voiceDetected).toBe(true);
  });

  it('gives silence for a tutor that says nothing', async () => {
    const bench = setup(chrome());
    const result = bench.trial('raw', () => Promise.resolve());
    await vi.advanceTimersByTimeAsync(
      BENCH_TIMES.silenceMs + BENCH_TIMES.tailMs + BENCH_TIMES.endMs,
    );
    expect((await result).speakingDb).toBe(-100);
  });

  it('measures silence without Web Audio', async () => {
    const bench = setup(chrome({ AudioContext: undefined }));
    const { result } = await trial(bench, 'raw');
    expect(result.silenceDb).toBe(-100);
    expect(result.voiceDetected).toBe(false);
  });

  it('says why the microphone did not open', async () => {
    getUserMedia.mockRejectedValue(new DOMException('No', 'NotAllowedError'));
    expect((await setup(chrome()).trial('raw', vi.fn())).error).toBe('NotAllowedError');
    getUserMedia.mockRejectedValue(null);
    expect((await setup(chrome()).trial('raw', vi.fn())).error).toBe('null');
    getUserMedia.mockResolvedValue(undefined);
    expect((await setup(chrome()).trial('raw', vi.fn())).error).toBe('Sin getUserMedia');
    expect((await setup(chrome({ navigator: {} })).trial('raw', vi.fn())).error).toBe(
      'Sin getUserMedia',
    );
  });

  it('says why the recognition did not start, closing the microphone', async () => {
    FakeRecognition.failsToStart = new DOMException('Busy', 'InvalidStateError');
    const bench = setup(chrome());
    expect((await bench.trial('cancelled', vi.fn())).error).toBe('InvalidStateError');
    expect(liveTrack.stop).toHaveBeenCalled();
    expect(closed).toBe(1);
    expect((await bench.trial('recognition', vi.fn())).error).toBe('InvalidStateError');
  });
});
