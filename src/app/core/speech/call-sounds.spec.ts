import { TestBed } from '@angular/core/testing';

import { CALL_SOUNDS, CallSounds, RING_STYLES } from './call-sounds';

/** The partials of every note, in each timbre. */
const PARTIALS = CALL_SOUNDS.partials.length;

/** A node of the fake graph: what it connects to. */
class FakeNode {
  connect = vi.fn((next: FakeNode) => next);
}

class FakeParam {
  value = 0;
  setValueAtTime = vi.fn();
  linearRampToValueAtTime = vi.fn();
  exponentialRampToValueAtTime = vi.fn();
}

class FakeOscillator extends FakeNode {
  type = '';
  frequency = new FakeParam();
  start = vi.fn();
  stop = vi.fn();
}

class FakeGain extends FakeNode {
  gain = new FakeParam();
}

class FakeSource extends FakeNode {
  buffer: unknown = null;
  start = vi.fn();
}

class FakeFilter extends FakeNode {
  type = '';
  frequency = new FakeParam();
}

/** The Web Audio of a browser, keeping every note it is asked to play. */
class FakeAudioContext {
  static created: FakeAudioContext[] = [];
  state: AudioContextState = 'suspended';
  currentTime = 10;
  sampleRate = 1_000;
  destination = new FakeNode();
  oscillators: FakeOscillator[] = [];
  sources: FakeSource[] = [];
  resume = vi.fn(() => {
    this.state = 'running';
    return Promise.resolve();
  });

  constructor() {
    FakeAudioContext.created.push(this);
  }

  createOscillator() {
    const oscillator = new FakeOscillator();
    this.oscillators.push(oscillator);
    return oscillator;
  }

  createGain() {
    return new FakeGain();
  }

  createDynamicsCompressor() {
    return new FakeNode();
  }

  createBiquadFilter() {
    return new FakeFilter();
  }

  createBuffer(_channels: number, length: number) {
    const samples = new Float32Array(length);
    return { getChannelData: () => samples };
  }

  createBufferSource() {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }

  /** The pitches played, one per note: every timbre has three partials, the first its pitch. */
  pitches(): number[] {
    return this.oscillators
      .filter((_, index) => index % PARTIALS === 0)
      .map((oscillator) => oscillator.frequency.value);
  }
}

describe('CallSounds', () => {
  let sounds: CallSounds;
  const context = () => FakeAudioContext.created[0];

  beforeEach(() => {
    FakeAudioContext.created = [];
    vi.stubGlobal('AudioContext', FakeAudioContext);
    vi.useFakeTimers();
    sounds = TestBed.inject(CallSounds);
  });

  afterEach(() => {
    sounds.stop();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('creates nothing until the first sound, and then wakes the audio up', () => {
    expect(FakeAudioContext.created).toHaveLength(0);
    sounds.ring('bells');
    expect(FakeAudioContext.created).toHaveLength(1);
    expect(context().resume).toHaveBeenCalledOnce();
    sounds.hangUp();
    expect(FakeAudioContext.created).toHaveLength(1);
    expect(context().resume).toHaveBeenCalledOnce();
  });

  it('rings the style chosen, every note with its partials, again and again until it stops', () => {
    sounds.ring('bells');
    const bells = CALL_SOUNDS.rings.bells;
    expect(context().pitches()).toEqual(bells.notes.map((note) => note.frequency));
    expect(context().oscillators).toHaveLength(bells.notes.length * PARTIALS);
    vi.advanceTimersByTime(bells.everyMs);
    expect(context().pitches()).toHaveLength(bells.notes.length * 2);
    sounds.stop();
    vi.advanceTimersByTime(bells.everyMs * 3);
    expect(context().pitches()).toHaveLength(bells.notes.length * 2);
  });

  it('plays the tune in its own timbre, of wood, lower than the bells', () => {
    sounds.sample('melody');
    const melody = CALL_SOUNDS.rings.melody;
    expect(
      context()
        .oscillators.map((oscillator) => oscillator.frequency.value)
        .slice(0, 3),
    ).toEqual(melody.timbre.map((partial) => melody.notes[0].frequency * partial.ratio));
  });

  it.each(RING_STYLES)('has a ring of notes for %s', (style) => {
    sounds.sample(style);
    expect(context().pitches().length).toBeGreaterThan(1);
  });

  it('plays a ring once to try it, silencing the one that rang', () => {
    sounds.ring('trill');
    const rang = context().pitches().length;
    sounds.sample('melody');
    vi.advanceTimersByTime(CALL_SOUNDS.rings.trill.everyMs * 2);
    expect(context().pitches()).toHaveLength(rang + CALL_SOUNDS.rings.melody.notes.length);
  });

  it('starts another ring over the one that rang', () => {
    sounds.ring('trill');
    sounds.ring('bells');
    const after = context().pitches().length;
    vi.advanceTimersByTime(CALL_SOUNDS.rings.bells.everyMs);
    expect(context().pitches()).toHaveLength(after + CALL_SOUNDS.rings.bells.notes.length);
  });

  it('connects once the ring is heard whole, with a click and its notes', async () => {
    sounds.ring('bells');
    let connected = false;
    void sounds.connect().then(() => (connected = true));
    await vi.advanceTimersByTimeAsync(500);
    expect(context().sources).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(context().sources).toHaveLength(1);
    expect(context().pitches().slice(-CALL_SOUNDS.connect.notes.length)).toEqual(
      CALL_SOUNDS.connect.notes.map((note) => note.frequency),
    );
    expect(connected).toBe(true);
  });

  it('connects at once once the ring was heard whole', async () => {
    sounds.ring('bells');
    await vi.advanceTimersByTimeAsync(CALL_SOUNDS.rings.bells.everyMs);
    void sounds.connect();
    await Promise.resolve();
    expect(context().sources).toHaveLength(1);
  });

  it('connects at once with no ring before', async () => {
    let connected = false;
    void sounds.connect().then(() => (connected = true));
    await Promise.resolve();
    expect(context().sources).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(connected).toBe(true);
  });

  it('hangs up with its notes going down, and the ring stops', () => {
    sounds.ring('bells');
    sounds.hangUp();
    const pitches = context().pitches().slice(-CALL_SOUNDS.hangUp.notes.length);
    expect(pitches).toEqual([...pitches].sort((a, b) => b - a));
    const after = context().pitches().length;
    vi.advanceTimersByTime(CALL_SOUNDS.rings.bells.everyMs * 2);
    expect(context().pitches()).toHaveLength(after);
  });

  it('goes on in silence in a browser without Web Audio', async () => {
    vi.stubGlobal('AudioContext', undefined);
    sounds.ring('trill');
    sounds.hangUp();
    const connected = sounds.connect();
    await vi.advanceTimersByTimeAsync(1_000);
    await expect(connected).resolves.toBeUndefined();
    expect(FakeAudioContext.created).toHaveLength(0);
  });
});
