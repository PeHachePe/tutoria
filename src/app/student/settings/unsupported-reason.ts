/**
 * Why this browser cannot do something of the voice (7.4n7a, D-163): no speech recognition at all,
 * or no voice of the language to speak with. What depends on the browser is shown disabled and
 * struck through, with this in its tooltip, instead of hidden.
 */
export type UnsupportedReason = 'no-recognition' | 'no-voice';

/** What the tooltip of a feature the browser does not support says. */
export const UNSUPPORTED_REASONS: Readonly<Record<UnsupportedReason, string>> = {
  'no-recognition': $localize`:@@voice.unsupported.noRecognition:Tu navegador no reconoce la voz. Prueba con Chrome, Edge o Safari.`,
  'no-voice': $localize`:@@voice.unsupported.noVoice:Tu navegador no tiene una voz en este idioma.`,
};
