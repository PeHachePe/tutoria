/** The quietest level reported: below it, the microphone hears nothing. */
export const SILENT_DB = -100;

/** The level of some samples of the microphone, in dB of full scale (their root mean square). */
export function levelDb(samples: Float32Array): number {
  if (!samples.length) return SILENT_DB;
  let sum = 0;
  for (const sample of samples) sum += sample * sample;
  const rms = Math.sqrt(sum / samples.length);
  return Math.max(SILENT_DB, 20 * Math.log10(rms || Number.MIN_VALUE));
}

/**
 * When a level is the student's voice (7.4n7b, D-164), measured in Edge with the bench of /dev/eco:
 * with echo cancellation, the tutor leaves the room's noise as it was, and a voice near the
 * microphone is some 20 dB over it.
 */
export const VOICE_ONSET = {
  /** Over the noise of the room. */
  marginDb: 15,
  /** For this long: a knock or a click is shorter. */
  holdMs: 300,
  /** Only learning the noise first, while the echo cancellation adapts to the tutor's voice. */
  warmupMs: 1_000,
  /** The noise of the room is the quietest level of this last stretch. */
  floorWindowMs: 3_000,
  /** A floor below this is no room but a muted microphone: any sound would seem a voice. */
  minFloorDb: -70,
} as const;

/**
 * A detector of the student's voice by its level, for a browser whose recognition gives nothing
 * while the tutor speaks (Edge): it is given each level of the microphone with its time, and says
 * whether a voice is being heard. The noise of the room is learnt as it goes.
 */
export function createVoiceOnset(
  limits: typeof VOICE_ONSET = VOICE_ONSET,
): (level: number, at: number) => boolean {
  const recent: { level: number; at: number }[] = [];
  let firstAt: number | undefined;
  let voicedSince: number | undefined;
  return (level, at) => {
    firstAt ??= at;
    recent.push({ level, at });
    while (recent[0] && recent[0].at < at - limits.floorWindowMs) recent.shift();
    const floor = Math.max(limits.minFloorDb, Math.min(...recent.map((each) => each.level)));
    if (at - firstAt < limits.warmupMs || level < floor + limits.marginDb) {
      voicedSince = undefined;
      return false;
    }
    voicedSince ??= at;
    return at - voicedSince >= limits.holdMs;
  };
}
