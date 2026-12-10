import { createVoiceOnset, levelDb, SILENT_DB, VOICE_ONSET } from './voice-onset';

describe('levelDb', () => {
  it('is the level of the samples in dB of full scale', () => {
    expect(levelDb(new Float32Array([1, -1, 1, -1]))).toBeCloseTo(0);
    expect(levelDb(new Float32Array([0.1, -0.1]))).toBeCloseTo(-20);
  });

  it('floors silence and no samples at the quietest level', () => {
    expect(levelDb(new Float32Array([0, 0]))).toBe(SILENT_DB);
    expect(levelDb(new Float32Array([]))).toBe(SILENT_DB);
    expect(levelDb(new Float32Array([1e-9]))).toBe(SILENT_DB);
  });
});

describe('createVoiceOnset', () => {
  const step = 50;

  /** Feeds a level every 50 ms from `from` for `ms`; whether it said voice at the end. */
  function feed(
    onset: ReturnType<typeof createVoiceOnset>,
    level: number,
    from: number,
    ms: number,
  ) {
    let voice = false;
    for (let at = from; at < from + ms; at += step) voice = onset(level, at);
    return voice;
  }

  it('hears a voice well over the noise of the room for a moment', () => {
    const onset = createVoiceOnset();
    expect(feed(onset, -45, 0, 1_500)).toBe(false);
    expect(feed(onset, -25, 1_500, VOICE_ONSET.holdMs - step)).toBe(false);
    expect(feed(onset, -25, 1_500 + VOICE_ONSET.holdMs - step, 2 * step)).toBe(true);
  });

  it('does not take a short knock, nor a sound a little over the noise, for a voice', () => {
    const onset = createVoiceOnset();
    feed(onset, -45, 0, 1_500);
    expect(feed(onset, -20, 1_500, 2 * step)).toBe(false);
    expect(feed(onset, -45, 1_600, 2 * step)).toBe(false);
    expect(feed(onset, -35, 1_700, 1_000)).toBe(false);
  });

  it('only learns the noise at first: the echo cancellation is still adapting', () => {
    const onset = createVoiceOnset();
    expect(feed(onset, -45, 0, 2 * step)).toBe(false);
    expect(feed(onset, -20, 2 * step, VOICE_ONSET.warmupMs)).toBe(false);
  });

  it('follows the noise of the room as it changes, forgetting the old', () => {
    const onset = createVoiceOnset();
    feed(onset, -60, 0, 1_500);
    // Louder for longer than it remembers: the new noise, over which a voice must now rise
    expect(feed(onset, -38, 1_500, VOICE_ONSET.floorWindowMs + 500)).toBe(false);
    expect(feed(onset, -30, 5_000, 1_000)).toBe(false);
    expect(feed(onset, -20, 6_000, 1_000)).toBe(true);
  });

  it('does not take the floor below the quietest room it trusts', () => {
    const onset = createVoiceOnset();
    feed(onset, SILENT_DB, 0, 1_500);
    expect(feed(onset, VOICE_ONSET.minFloorDb + 5, 1_500, 1_000)).toBe(false);
  });
});
