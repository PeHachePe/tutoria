import { NgComponentOutlet } from '@angular/common';
import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { DEV_TOOLBAR } from './core/dev-toolbar-token';
import { DEMO_RIBBON } from './core/public-demo';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, NgComponentOutlet],
  template: `
    <router-outlet />
    @if (devToolbar) {
      <ng-container *ngComponentOutlet="devToolbar" />
    }
    @if (demoRibbon) {
      <!-- Outside <main>: a landmark of its own, as the development tools have (7.4g5b) -->
      <aside i18n-aria-label="@@demo.ribbon.landmark" aria-label="Demostración">
        <ng-container *ngComponentOutlet="demoRibbon" />
      </aside>
    }
  `,
})
export class App {
  /** Only in development builds. */
  protected readonly devToolbar = inject(DEV_TOOLBAR, { optional: true });
  /** Only in the public demo (7.4h3). */
  protected readonly demoRibbon = inject(DEMO_RIBBON, { optional: true });
}
