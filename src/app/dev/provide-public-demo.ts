import { EnvironmentProviders, makeEnvironmentProviders } from '@angular/core';

import { DEMO_RIBBON, DEMO_SITE_LINK, PUBLIC_DEMO } from '../core/public-demo';
import { DemoRibbon } from './demo-ribbon';

/**
 * Makes the build the public demo (7.4h3): the ribbon over every page, the notice of the login and
 * no link to itself. Only environment.demo-public.ts registers it.
 */
export function providePublicDemo(): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: PUBLIC_DEMO, useValue: true },
    { provide: DEMO_RIBBON, useValue: DemoRibbon },
    { provide: DEMO_SITE_LINK, useValue: null },
  ]);
}
