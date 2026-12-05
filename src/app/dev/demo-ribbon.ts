import {
  afterNextRender,
  Component,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  inject,
  signal,
} from '@angular/core';

/**
 * The «DEMO» ribbon of the public demo (7.4h3): a long band across the bottom left corner, fixed,
 * in the primary colour with a stitched edge, like a plaster; the badge of the brand goes with it.
 * The bottom right corner is the folded tutor's, and the ribbon covered its mascot. Clicks go
 * through it, so it never covers a control, and screen readers read it as a note.
 *
 * As clicks go through, it never gets a hover of its own: it follows the mouse over the whole page
 * and fades while the pointer is in its corner, so what is under it («Ejecutar pruebas» in the
 * workspace) can be seen before clicking it.
 *
 * On a touch screen (a phone, a tablet) there is no mouse, so the band could never fade and would
 * cover what is under it: it is not drawn there, where the badge of the brand says it alone, and
 * screen readers still read the note.
 */
@Component({
  selector: 'app-demo-ribbon',
  template: `
    <span class="sr-only" i18n="@@demo.ribbon"
      >Versión de demostración: datos de ejemplo y un tutor sin inteligencia artificial</span
    >
    <!-- The band, 20rem long and about 2.2rem high, is centred 5rem up and 5rem in from the corner
         (start: 5 - 20 / 2; bottom: 5 - 2.2 / 2), so it crosses the corner from the left edge to
         the bottom one, clear of the simulator button; the 15rem box clips its ends at those edges -->
    <p
      aria-hidden="true"
      class="absolute start-[-5rem] bottom-[3.9rem] w-80 rotate-45 border-y-2 border-dashed border-on-primary/70 bg-primary py-1.5 text-center text-label-large font-bold tracking-[0.3em] text-on-primary shadow-md outline-4 outline-primary rtl:-rotate-45 pointer-coarse:hidden"
    >
      DEMO
    </p>
  `,
  host: {
    role: 'note',
    class:
      'pointer-events-none fixed start-0 bottom-0 z-10 size-60 overflow-hidden motion-safe:transition-opacity print:hidden',
    // Faint while the pointer is in its corner, to show what is under it
    '[class.opacity-15]': 'faded()',
  },
})
export class DemoRibbon {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Whether the pointer is in the corner of the ribbon. */
  protected readonly faded = signal(false);

  constructor() {
    // A native listener and not a host one: a host listener would check the view on every move of
    // the mouse over the whole app, while the signal only changes on entering or leaving the corner
    const document = inject(DOCUMENT);
    const follow = (event: MouseEvent) => this.follow(event);
    afterNextRender(() => document.addEventListener('mousemove', follow, { passive: true }));
    inject(DestroyRef).onDestroy(() => document.removeEventListener('mousemove', follow));
  }

  private follow(event: MouseEvent): void {
    const corner = this.host.nativeElement.getBoundingClientRect();
    this.faded.set(
      event.clientX >= corner.left &&
        event.clientX <= corner.right &&
        event.clientY >= corner.top &&
        event.clientY <= corner.bottom,
    );
  }
}
