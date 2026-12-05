import { EnvironmentProviders } from '@angular/core';
import { Routes } from '@angular/router';

import { provideMockData } from '../app/data/mock/provide-mock-data';
import { devRoutes } from '../app/dev/dev.routes';
import { provideDemoAccounts } from '../app/dev/provide-demo-accounts';
import { provideDevToolbar } from '../app/dev/provide-dev-toolbar';
import { providePublicDemo } from '../app/dev/provide-public-demo';

/**
 * The public demo (7.4h3), in a Vercel project of its own: everything simulated, as `npm start`,
 * with its ribbon and the notice of the login. Nothing reaches a server: no Supabase, no AI.
 */
export const environment = {
  dataProviders: [provideMockData()] as EnvironmentProviders[],
  devProviders: [
    provideDevToolbar(),
    provideDemoAccounts(),
    providePublicDemo(),
  ] as EnvironmentProviders[],
  devRoutes: devRoutes as Routes,
};
