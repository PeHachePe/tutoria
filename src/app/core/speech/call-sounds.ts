import { DOCUMENT, inject, Service } from '@angular/core';

/**
 * One note, like a small bell: its pitch, when it starts after the sound starts and how long it
 * takes to fade, in seconds.
 */
interface Note {
  readonly frequency: number;
  readonly at: number;
  readonly length: number;
}

/** A ring: its notes, and from one to the next. */
interface Ring extends Sound {
  readonly everyMs: number;
}

/** The rings the student chooses from in the settings (7.4n7a), the trill by default. */
export const RING_STYLES = ['trill', 'bells', 'drops', 'melody'] as const;
export type RingStyle = (typeof RING_STYLES)[number];

/** A trill: two notes swapping fast, as an old phone rang, for this long. */
function trill(low: number, high: number, lengthS: number): Note[] {
  const step = 0.05;
  return Array.from({ length: Math.round(lengthS / step) }, (_, index) => ({
    frequency: index % 2 ? high : low,
    at: index * step,
    length: step * 1.6,
  }));
}

/** The partials of a note, over its pitch, with their loudness. */
type Timbre = readonly { readonly ratio: number; readonly gain: number }[];

/** A sound: its notes, their timbre if not the bell's and, for the connection, a click before. */
interface Sound {
  readonly notes: readonly Note[];
  readonly timbre?: Timbre;
  readonly click?: boolean;
}

/**
 * The sounds of a call (7.4n7a), made with Web Audio and no files: short and soft, so that they
 * say what happens without startling anyone in a classroom, but clear on the speakers of a laptop.
 */
export const CALL_SOUNDS = {
  /** The loudness of all the sounds, out of 1, before the compressor that keeps them even. */
  volume: 0.35,
  /**
   * The partials of each note, over its pitch, with their loudness: a pure tone sounds thin and
   * almost vanishes on small speakers, which barely give the low ones.
   */
  partials: [
    { ratio: 1, gain: 1 },
    { ratio: 2, gain: 0.4 },
    { ratio: 3, gain: 0.15 },
  ],
  /** The rings, again and again while the call gets ready; each is heard whole at least once. */
  rings: {
    /** A soft trill, twice, as a phone rings. */
    trill: {
      notes: [...trill(739.99, 932.33, 0.8), ...trill(739.99, 932.33, 0.8).map(later(1.1))],
      everyMs: 3_200,
    },
    /** High notes here and there, short, as drops of water. */
    drops: {
      notes: [
        { frequency: 1_318.51, at: 0, length: 0.3 },
        { frequency: 1_046.5, at: 0.14, length: 0.3 },
        { frequency: 1_567.98, at: 0.28, length: 0.3 },
        { frequency: 1_174.66, at: 0.5, length: 0.45 },
      ],
      everyMs: 2_400,
    },
    /**
     * A short tune of wood, as a marimba: lower than the others, warm, and with its own rhythm
     * (short, short, long), so it is never taken for the bells, which go up evenly.
     */
    melody: {
      timbre: [
        { ratio: 1, gain: 1 },
        { ratio: 4, gain: 0.35 },
        { ratio: 10, gain: 0.08 },
      ],
      notes: [
        { frequency: 392, at: 0, length: 0.22 },
        { frequency: 392, at: 0.14, length: 0.22 },
        { frequency: 523.25, at: 0.28, length: 0.45 },
        { frequency: 329.63, at: 0.7, length: 0.25 },
        { frequency: 349.23, at: 0.84, length: 0.25 },
        { frequency: 392, at: 0.98, length: 0.7 },
      ],
      everyMs: 3_000,
    },
    /** Two notes going up, twice, as small bells. */
    bells: {
      notes: [
        { frequency: 659.25, at: 0, length: 0.5 },
        { frequency: 880, at: 0.2, length: 0.6 },
        { frequency: 659.25, at: 0.6, length: 0.5 },
        { frequency: 880, at: 0.8, length: 0.9 },
      ],
      everyMs: 2_600,
    },
  } satisfies Record<RingStyle, Ring>,
  /**
   * A click and three notes going up, quick and higher than the ring: the call is on. Unlike the
   * ring (two notes) and the end (going down), so it is told apart at once.
   */
  connect: {
    click: true,
    notes: [
      { frequency: 1_046.5, at: 0.03, length: 0.35 },
      { frequency: 1_318.51, at: 0.13, length: 0.35 },
      { frequency: 1_567.98, at: 0.23, length: 0.6 },
    ],
  },
  /** Three notes going down: the call is over. */
  hangUp: {
    notes: [
      { frequency: 783.99, at: 0, length: 0.3 },
      { frequency: 659.25, at: 0.2, length: 0.3 },
      { frequency: 523.25, at: 0.4, length: 0.5 },
    ],
  },
} as const satisfies Record<string, unknown>;

/** How long the click and the notes of the connection last, before the tutor speaks. */
const CONNECT_MS = 800;
/** The gain cannot fade exponentially to zero: this is silence. */
const SILENT = 0.0001;
/** The note reaches its loudness this soon: a bell is struck, it does not grow. */
const ATTACK_S = 0.006;
/** The click: a burst of noise this long, around this pitch. */
const CLICK = { lengthS: 0.025, frequency: 2_500, gain: 0.8 } as const;

/**
 * Plays the sounds of a call (7.4n7a): the only class that touches Web Audio. Without it in the
 * browser, everything goes on in silence. The context is created on the first sound, which always
 * follows the press of «Llamar al tutor», as browsers ask.
 */
@Service()
export class CallSounds {
  private readonly window = inject(DOCUMENT).defaultView;
  private context: AudioContext | null = null;
  /** Where every note goes: the volume, and a compressor so that no sound clips. */
  private output: AudioNode | null = null;
  private ringTimer: ReturnType<typeof setInterval> | undefined;
  private ringStartedAt = 0;
  /** How long the ring playing lasts, to hear it whole once. */
  private ringLengthMs = 0;

  /** The call is getting ready: the ring chosen, again and again, until it connects or stops. */
  ring(style: RingStyle): void {
    this.stop();
    const ring = CALL_SOUNDS.rings[style];
    this.ringStartedAt = Date.now();
    this.ringLengthMs = Math.max(...ring.notes.map((note) => note.at + note.length)) * 1_000;
    this.play(ring);
    this.ringTimer = setInterval(() => this.play(ring), ring.everyMs);
  }

  /**
   * The call is ready: the ring stops, once heard, and the click sounds. Resolves once it is over,
   * for the tutor to speak after it.
   */
  async connect(): Promise<void> {
    if (this.ringTimer !== undefined) {
      const rest = this.ringStartedAt + this.ringLengthMs - Date.now();
      if (rest > 0) await wait(rest);
    }
    this.stop();
    this.play(CALL_SOUNDS.connect);
    await wait(CONNECT_MS);
  }

  /** «Probar» in the settings: the ring once, without what was ringing. */
  sample(style: RingStyle): void {
    this.stop();
    this.play(CALL_SOUNDS.rings[style]);
  }

  /** The call is over: the notes going down. */
  hangUp(): void {
    this.stop();
    this.play(CALL_SOUNDS.hangUp);
  }

  /** The ring stops, with nothing after it: the call did not start. */
  stop(): void {
    clearInterval(this.ringTimer);
    this.ringTimer = undefined;
  }

  private play(sound: Sound): void {
    const context = this.audio();
    if (!context || !this.output) return;
    // A context created without a press of the student stays suspended until one
    if (context.state === 'suspended') void context.resume();
    const now = context.currentTime;
    if (sound.click) this.click(context, this.output, now);
    const timbre = sound.timbre ?? CALL_SOUNDS.partials;
    for (const note of sound.notes) this.bell(context, this.output, now, note, timbre);
  }

  /** A note with its partials, struck and fading, as a small bell or a marimba. */
  private bell(
    context: AudioContext,
    output: AudioNode,
    now: number,
    note: Note,
    timbre: Timbre,
  ): void {
    const start = now + note.at;
    const end = start + note.length;
    for (const { ratio, gain: loudness } of timbre) {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.value = note.frequency * ratio;
      envelope(gain.gain, start, end, loudness);
      oscillator.connect(gain).connect(output);
      oscillator.start(start);
      oscillator.stop(end);
    }
  }

  /** A very short burst of noise around a high pitch: a click, as a line that connects. */
  private click(context: AudioContext, output: AudioNode, now: number): void {
    const length = Math.ceil(context.sampleRate * CLICK.lengthS);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (const index of samples.keys()) samples[index] = Math.random() * 2 - 1;
    const noise = context.createBufferSource();
    noise.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = CLICK.frequency;
    const gain = context.createGain();
    envelope(gain.gain, now, now + CLICK.lengthS, CLICK.gain);
    noise.connect(filter).connect(gain).connect(output);
    noise.start(now);
  }

  private audio(): AudioContext | null {
    const AudioContextClass = this.window?.AudioContext;
    if (!this.context && AudioContextClass) {
      const context = new AudioContextClass();
      const volume = context.createGain();
      volume.gain.value = CALL_SOUNDS.volume;
      const compressor = context.createDynamicsCompressor();
      volume.connect(compressor).connect(context.destination);
      this.context = context;
      this.output = volume;
    }
    return this.context;
  }
}

/** Struck at once to its loudness, and fading to silence by the end. */
function envelope(gain: AudioParam, start: number, end: number, loudness: number): void {
  gain.setValueAtTime(SILENT, start);
  gain.exponentialRampToValueAtTime(loudness, start + ATTACK_S);
  gain.exponentialRampToValueAtTime(SILENT, end);
}

/** The same note, this much later. */
function later(seconds: number): (note: Note) => Note {
  return (note) => ({ ...note, at: note.at + seconds });
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
