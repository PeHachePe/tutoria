import { InjectionToken, Type } from '@angular/core';

/**
 * The public demo (7.4h3): the same app with the mock data and the simulated tutor, in a Vercel
 * project of its own, so the real one carries nothing of the mock data (D-014, D-053).
 */
export const PUBLIC_DEMO_URL = 'https://tutoria-demo.vercel.app';

/** Where the login sends whoever wants to try the app without an account; null inside the demo. */
export const DEMO_SITE_LINK = new InjectionToken<string | null>('DEMO_SITE_LINK', {
  factory: () => PUBLIC_DEMO_URL,
});

/** Whether this build is the public demo: the login then says what is simulated. */
export const PUBLIC_DEMO = new InjectionToken<boolean>('PUBLIC_DEMO', { factory: () => false });

/** The «DEMO» ribbon the app draws over every page; only the public demo provides it. */
export const DEMO_RIBBON = new InjectionToken<Type<unknown>>('DEMO_RIBBON');
