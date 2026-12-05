import { Component } from '@angular/core';

/**
 * The «DEMO» ribbon of the public demo (7.4h3): a band across the bottom right corner, fixed, like
 * a plaster. Clicks go through it, so it never covers a control, and screen readers read it as a
 * note.
 */
@Component({
  selector: 'app-demo-ribbon',
  template: `
    <p
      class="absolute end-[-2.1rem] bottom-[0.55rem] w-28 -rotate-45 bg-tertiary text-center text-label-small font-bold tracking-widest text-on-tertiary shadow-md rtl:rotate-45"
    >
      <span aria-hidden="true">DEMO</span>
      <span class="sr-only" i18n="@@demo.ribbon"
        >Versión de demostración: datos de ejemplo y un tutor sin inteligencia artificial</span
      >
    </p>
  `,
  host: {
    role: 'note',
    class: 'pointer-events-none fixed end-0 bottom-0 z-[1000] size-16 overflow-hidden print:hidden',
  },
})
export class DemoRibbon {}
