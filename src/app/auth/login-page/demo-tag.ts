import { Component, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';

/**
 * The link of the real login to the public demo (7.4h3): a price tag that hangs by a string from
 * the bottom of the card, in the primary colour of the theme, with a reinforced hole, stitching and
 * two stars. It hangs a little tilted and straightens under the pointer.
 */
@Component({
  selector: 'app-demo-tag',
  imports: [MatIcon],
  template: `
    <span aria-hidden="true" class="h-7 w-0.5 bg-outline"></span>
    <a
      [href]="href()"
      class="-mt-1.5 origin-top rotate-6 drop-shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary motion-safe:transition motion-safe:hover:rotate-0"
    >
      <span
        class="price-tag relative flex w-36 flex-col items-center bg-primary px-2 pt-7 pb-2 text-center text-on-primary"
      >
        <!-- The hole, with its reinforcement ring -->
        <span
          aria-hidden="true"
          class="absolute top-2.5 left-1/2 size-3 -translate-x-1/2 rounded-full bg-canvas ring-2 ring-current/40"
        ></span>
        <!-- Stitching inside the edge -->
        <span
          class="flex w-full flex-col items-center gap-0.5 rounded-sm border border-dashed border-on-primary/60 px-1 py-1.5"
        >
          <span class="flex items-center gap-1 text-label-small tracking-widest uppercase">
            <mat-icon class="size-3.5! text-[0.875rem]!" aria-hidden="true">star</mat-icon>
            <span i18n="@@login.tryDemoFree">Gratis</span>
            <mat-icon class="size-3.5! text-[0.875rem]!" aria-hidden="true">star</mat-icon>
          </span>
          <span class="text-title-medium leading-tight font-bold" i18n="@@login.tryDemo"
            >Probar la demo</span
          >
          <span class="text-label-medium" i18n="@@login.tryDemoDetail">sin cuenta</span>
        </span>
      </span>
    </a>
  `,
  host: { class: 'flex flex-col items-center' },
})
export class DemoTag {
  /** Where the demo is. */
  readonly href = input.required<string>();
}
