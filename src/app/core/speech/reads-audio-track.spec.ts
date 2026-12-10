import type { RecognitionApi, RecognitionConstructor } from './speech-recognition-api';
import { deadTrack as deadTrackOf, ignoresAudioTrack, readsAudioTrack } from './reads-audio-track';

/** A recognition that rejects a dead track, as one that reads tracks does, or ignores it. */
function recognition(readsTracks: boolean) {
  const calls = { starts: [] as unknown[], aborts: 0 };
  class Probe implements Partial<RecognitionApi> {
    start(track?: MediaStreamTrack): void {
      calls.starts.push(track);
      if (readsTracks) throw new DOMException('Not live', 'InvalidStateError');
    }
    abort(): void {
      calls.aborts++;
    }
  }
  return { Recognition: Probe as unknown as RecognitionConstructor, calls };
}

const deadTrack = { kind: 'video', readyState: 'ended' } as MediaStreamTrack;

describe('readsAudioTrack', () => {
  it('is true where the recognition rejects a dead track: it reads the track it is given', () => {
    const { Recognition, calls } = recognition(true);
    expect(readsAudioTrack(Recognition, deadTrack)).toBe(true);
    expect(calls.starts).toEqual([deadTrack]);
    expect(calls.aborts).toBe(0);
  });

  it('is false where the recognition ignores the track, and stops what it started', () => {
    const { Recognition, calls } = recognition(false);
    expect(readsAudioTrack(Recognition, deadTrack)).toBe(false);
    expect(calls.aborts).toBe(1);
  });

  it('is false without the standard recognition or a track to try', () => {
    const { Recognition, calls } = recognition(true);
    expect(readsAudioTrack(undefined, deadTrack)).toBe(false);
    expect(readsAudioTrack(Recognition, undefined)).toBe(false);
    expect(calls.starts).toEqual([]);
  });
});

describe('ignoresAudioTrack', () => {
  it('is true in Edge, which takes the track but transcribes nothing of it', () => {
    expect(ignoresAudioTrack({ userAgentData: { brands: [{ brand: 'Microsoft Edge' }] } })).toBe(
      true,
    );
    expect(ignoresAudioTrack({ userAgent: 'Mozilla/5.0 Chrome/158.0.0.0 Edg/158.0.0.0' })).toBe(
      true,
    );
  });

  it('is false elsewhere, and without a navigator', () => {
    expect(ignoresAudioTrack({ userAgentData: { brands: [{ brand: 'Google Chrome' }] } })).toBe(
      false,
    );
    expect(ignoresAudioTrack({ userAgent: 'Mozilla/5.0 Chrome/158.0.0.0 Safari/537.36' })).toBe(
      false,
    );
    expect(ignoresAudioTrack(undefined)).toBe(false);
  });
});

describe('deadTrack', () => {
  it('is the stopped track of a canvas', () => {
    const stop = vi.fn();
    const track = { stop };
    const document = {
      createElement: () => ({ captureStream: () => ({ getVideoTracks: () => [track] }) }),
    } as unknown as Document;
    expect(deadTrackOf(document)).toBe(track);
    expect(stop).toHaveBeenCalled();
  });

  it('is none where a canvas cannot be captured, or without a document', () => {
    const document = { createElement: () => ({}) } as unknown as Document;
    expect(deadTrackOf(document)).toBeUndefined();
    expect(deadTrackOf(undefined)).toBeUndefined();
  });
});
