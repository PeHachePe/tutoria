import { afterNextRender, DestroyRef, DOCUMENT, inject, Injector, Service } from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';

/**
 * After each navigation, moves the focus to the main heading of the new page (`main h1`), so screen
 * reader and keyboard users start reading the new content instead of staying on the old link
 * (4.8, D-002). The first page load is left alone: the browser already starts at the top. So is a
 * navigation that only changes the query or the fragment, such as a selector of the page (the group
 * of the live session) or a page fixing its own URL (the attempt detail): the focus stays on the
 * control, and the page is the same. So is a page that moved the focus into its content itself
 * while it opened, such as the catalog to the exercise the student comes from (7.4n4), whichever
 * comes first; not a control that only stayed focused because the page was reused, such as
 * «Siguiente ejercicio» in the workspace.
 */
@Service()
export class HeadingFocus {
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  /** What had the focus when the navigation started: the link or button that navigated. */
  private focusedAtStart: Element | null = null;

  constructor() {
    /** The path of the current page, without query nor fragment; null before the first load. */
    let currentPath: string | null = null;
    // Router.events is the only API that reports the start and the end of navigations (RxJS only
    // where an API is already an Observable, 4.8).
    const subscription = inject(Router).events.subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.focusedAtStart = this.document.activeElement;
        return;
      }
      if (!(event instanceof NavigationEnd)) return;
      const path = event.urlAfterRedirects.split(/[?#]/)[0];
      const isNewPage = currentPath !== null && path !== currentPath;
      currentPath = path;
      if (isNewPage) {
        afterNextRender(() => this.focusHeading(), { injector: this.injector });
      }
    });
    inject(DestroyRef).onDestroy(() => subscription.unsubscribe());
  }

  private focusHeading(): void {
    const main = this.document.querySelector('main');
    if (!main) return;
    const focused = this.document.activeElement;
    if (focused !== this.focusedAtStart && focused !== main && main.contains(focused)) return;
    const heading = main.querySelector<HTMLElement>('h1');
    if (!heading) return;
    // A heading is not focusable by default; -1 makes it focusable from code only, not with Tab.
    if (!heading.hasAttribute('tabindex')) {
      heading.tabIndex = -1;
    }
    heading.focus();
  }
}
