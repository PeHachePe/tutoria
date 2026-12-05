// No imports: the Edge Function `tutor` imports this file as it is (D-042), as `proactive-reason.ts`.

/**
 * How a question reached the tutor (7.4i1): typed in the field, dictated into it (even if it was
 * then retouched), said in the voice call, or written by the app from a shortcut such as
 * «Pregúntale al tutor». Only questions have one.
 */
export const TUTOR_CHANNELS = ['typed', 'dictated', 'call', 'shortcut'] as const;
export type TutorChannel = (typeof TUTOR_CHANNELS)[number];
