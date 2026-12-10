import type { RecognitionConstructor } from './speech-recognition-api';

/**
 * A track that is no longer live, to ask the recognition whether it reads tracks without opening
 * anything (7.4n7b): that of a canvas, which needs no permission.
 */
export function deadTrack(document: Document | undefined): MediaStreamTrack | undefined {
  // Not every canvas can be captured (jsdom, older browsers): then there is nothing to ask with
  const canvas: Partial<Pick<HTMLCanvasElement, 'captureStream'>> | undefined =
    document?.createElement('canvas');
  const track = canvas?.captureStream?.().getVideoTracks()[0];
  track?.stop();
  return track;
}

/** The navigator as far as telling Edge apart: its brands where it gives them, or its user agent. */
export interface BrowserIdentity {
  readonly userAgent?: string;
  readonly userAgentData?: { readonly brands: readonly { readonly brand: string }[] };
}

/**
 * Edge takes the track without an error, but its recognition (another service than Chrome's)
 * transcribes nothing of it: measured with the bench of /dev/eco (7.4n7b, D-164). There the call
 * opens the microphone as before. Told by the browser itself, as no trial can tell it.
 */
export function ignoresAudioTrack(navigator: BrowserIdentity | undefined): boolean {
  const brands = navigator?.userAgentData?.brands;
  if (brands) return brands.some(({ brand }) => brand === 'Microsoft Edge');
  return (navigator?.userAgent ?? '').includes(' Edg/');
}

/**
 * Whether this browser's recognition listens to the track it is given (`start(audioTrack)`), so
 * the call can hand it a microphone with echo cancellation (7.4n7b). A browser that reads the
 * track rejects a dead one at once, before it opens anything; one that does not ignores it and
 * starts its own microphone, which is aborted on the spot. Only the standard recognition is
 * tried: the prefixed one alone (Safari) does not read tracks, and trying it would open the
 * microphone.
 */
export function readsAudioTrack(
  Recognition: RecognitionConstructor | undefined,
  deadTrack: MediaStreamTrack | undefined,
): boolean {
  if (!Recognition || !deadTrack) return false;
  const probe = new Recognition();
  try {
    probe.start(deadTrack);
  } catch {
    return true;
  }
  probe.abort();
  return false;
}
