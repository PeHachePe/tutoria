import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, computed, effect, inject, Injector, untracked } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatTooltip } from '@angular/material/tooltip';

import { HELP_KEY, isTypingTarget } from '../../../shared/keyboard-shortcuts';
import { GUIDE_ANCHORS, GuideAnchor } from '../guide-anchor';
import { GuideStore } from '../guide-store';
import { HELP_PANEL_TITLE_ID, HelpPanel } from '../help-panel/help-panel';

/** Below this width the panel takes the whole screen (Material's breakpoint of phones). */
const PHONE = '(max-width: 599.98px)';
const PANEL_WIDTH = '26rem';

/**
 * The single entry to the guided help (2.12, ficha 13), in the top bar of both layouts: it opens the
 * help panel and, while first steps are left, shows a dot and says how many are done. It also
 * starts the welcome of the area when it is due. `?` opens and closes it too, from anywhere (7.4h1).
 */
@Component({
  selector: 'app-help-button',
  imports: [MatIconButton, MatIcon, MatTooltip, GuideAnchor],
  host: { '(document:keydown)': 'onKeydown($event)' },
  template: `
    <!-- The dot goes on a box of its own: the styles of Material would win over it on the button -->
    <span class="relative inline-flex">
      <button
        matIconButton
        type="button"
        [appGuideAnchor]="anchor"
        [attr.aria-label]="label()"
        matTooltip="Ayuda ({{ helpKey }})"
        i18n-matTooltip="@@helpButton.tooltip"
        (click)="open()"
      >
        <mat-icon>help</mat-icon>
      </button>
      @if (pending() > 0) {
        <span
          class="pointer-events-none absolute end-2 top-2 size-2.5 rounded-full border-2 border-primary-container bg-primary"
          aria-hidden="true"
        ></span>
      }
    </span>
  `,
})
export class HelpButton {
  private readonly guide = inject(GuideStore);
  private readonly dialog = inject(MatDialog);
  private readonly breakpoints = inject(BreakpointObserver);
  /** The panel works with the same GuideStore as its button, also one provided below the root. */
  private readonly injector = inject(Injector);

  protected readonly anchor = GUIDE_ANCHORS.help;
  protected readonly helpKey = HELP_KEY;
  protected readonly pending = this.guide.pendingFirstSteps;
  protected readonly label = computed(() => {
    const { done, total } = this.guide.firstSteps();
    return this.pending() > 0
      ? $localize`:@@helpButton.pending:Ayuda: ${done}:done: de ${total}:total: primeros pasos hechos`
      : $localize`:@@helpButton.label:Ayuda`;
  });

  constructor() {
    // At the edge with driver.js (4.8): the welcome waits for several signals at once (what was
    // saved and the data read, its screen open, the data notice accepted), and starting it is an
    // imperative call. It counts as seen as soon as it starts, so it runs once.
    effect(() => {
      if (this.guide.welcomeDue()) untracked(() => void this.guide.startWelcome());
    });
  }

  /**
   * `?` anywhere but where it writes. Control or ⌘ with it is another shortcut; Control and Alt
   * together are AltGr, which some keyboards need to write it. It opens the panel and, pressed again,
   * closes it; not over another dialog nor during a tour.
   */
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== HELP_KEY || event.defaultPrevented || isTypingTarget(event.target)) return;
    if (event.metaKey || event.ctrlKey !== event.altKey || this.guide.running()) return;
    const top = this.dialog.openDialogs.at(-1);
    if (top && !(top.componentInstance instanceof HelpPanel)) return;
    event.preventDefault();
    if (top) top.close();
    else this.open();
  }

  protected open(): void {
    const phone = this.breakpoints.isMatched(PHONE);
    this.dialog.open(HelpPanel, {
      panelClass: 'app-side-panel',
      position: { right: '0', top: '0' },
      height: '100dvh',
      width: phone ? '100vw' : PANEL_WIDTH,
      maxWidth: '100vw',
      ariaLabelledBy: HELP_PANEL_TITLE_ID,
      injector: this.injector,
      autoFocus: `#${HELP_PANEL_TITLE_ID}`,
    });
  }
}
