import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatDialogClose, MatDialogContent, MatDialogRef } from '@angular/material/dialog';
import { MatFormField, MatLabel, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { MatTooltip } from '@angular/material/tooltip';

import { keyboardShortcuts } from '../../../shared/keyboard-shortcuts';
import { Mascot } from '../../../shared/mascot/mascot';
import { IS_MAC } from '../../is-mac';
import { filterTasks, isTaskDone, orderTasks, taskAvailability } from '../guide-progress';
import { GuideStore } from '../guide-store';
import type { GuideTask } from '../guide-task';

/** The id of the title, which names the dialog (`ariaLabelledBy` of HelpButton). */
export const HELP_PANEL_TITLE_ID = 'help-panel-title';

/** The buttons that open the view of the shortcuts and leave it, which get the focus back. */
const SHORTCUTS_GO_ID = 'help-shortcuts-go';
const SHORTCUTS_BACK_ID = 'help-shortcuts-back';

/** A task as a row of the panel: done, or why it is not possible yet. */
interface TaskRow {
  readonly task: GuideTask;
  readonly done: boolean;
  /** Null when it can start. */
  readonly unavailable: string | null;
}

/**
 * The help panel (2.12, ficha 13): the first steps with their progress, «¿Cómo se hace…?» with a
 * filter, the beacons of the screen, the welcome and, folded, the keyboard shortcuts (7.1d).
 * Choosing anything closes it: the tour or the beacons start once it has closed (TourRunner).
 */
@Component({
  selector: 'app-help-panel',
  imports: [
    NgTemplateOutlet,
    MatButton,
    MatIconButton,
    MatIcon,
    MatDialogContent,
    MatDialogClose,
    MatFormField,
    MatLabel,
    MatPrefix,
    MatInput,
    MatProgressBar,
    MatTooltip,
    Mascot,
  ],
  templateUrl: './help-panel.html',
})
export class HelpPanel {
  protected readonly guide = inject(GuideStore);
  private readonly dialogRef = inject(MatDialogRef<HelpPanel>);

  protected readonly titleId = HELP_PANEL_TITLE_ID;
  protected readonly goId = SHORTCUTS_GO_ID;
  protected readonly backId = SHORTCUTS_BACK_ID;
  /** Its name and its tooltip: the arrow alone says nothing. */
  protected readonly backLabel = $localize`:@@helpPanel.shortcuts.back:Volver a la ayuda`;
  protected readonly query = signal('');
  protected readonly shortcuts = keyboardShortcuts(inject(IS_MAC));
  /** The view of the shortcuts instead of the help, from its top (7.4h1). */
  protected readonly showingShortcuts = signal(false);
  /** How far the help was scrolled, to go back there. */
  private helpScrollTop = 0;
  private readonly injector = inject(Injector);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;

  protected readonly firstSteps = this.guide.firstSteps;
  protected readonly firstStepRows = computed(() =>
    this.guide.firstStepTasks().map((task) => this.row(task)),
  );
  /** All done and not acknowledged yet: the mascot celebrates once, instead of the list. */
  protected readonly celebrating = computed(() => {
    const { total, next } = this.firstSteps();
    return total > 0 && next === undefined && !this.guide.state().firstStepsHidden;
  });
  /** Only drawn while there are first steps to show, so never with a total of zero. */
  protected readonly percent = computed(() => {
    const { done, total } = this.firstSteps();
    return (done / total) * 100;
  });
  /** With a filter, every task matches; without one, the first steps are above already. */
  protected readonly howToRows = computed(() => {
    const query = this.query().trim();
    const tasks = query
      ? orderTasks(filterTasks(this.guide.tasks(), query), this.guide.screen(), [])
      : orderTasks(
          this.guide.tasks(),
          this.guide.screen(),
          this.guide.firstStepsShown() ? this.guide.firstStepTasks() : [],
        );
    return tasks.map((task) => this.row(task));
  });

  constructor() {
    // What the data says may have changed since the area opened
    this.guide.refreshFacts();
  }

  protected onQuery(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }

  protected start(row: TaskRow): void {
    if (row.unavailable !== null) return;
    this.dialogRef.close();
    void this.guide.startTask(row.task);
  }

  /** Every piece of the screen open, one after the other. */
  protected startScreenTour(tour: GuideTask): void {
    this.dialogRef.close();
    void this.guide.startTask(tour);
  }

  protected toggleBeacons(): void {
    this.dialogRef.close();
    if (this.guide.beaconsShown()) {
      this.guide.hideBeacons();
    } else {
      void this.guide.showBeacons();
    }
  }

  protected showWelcome(): void {
    this.dialogRef.close();
    void this.guide.startWelcome();
  }

  /**
   * The shortcuts take the place of the help, from their top, with the focus on their title. The
   * help keeps where it was, to go back there.
   */
  protected openShortcuts(): void {
    this.helpScrollTop = this.scroller().scrollTop;
    this.switchView(true, (scroller) => {
      scroller.scrollTo({ top: 0 });
      this.focus(HELP_PANEL_TITLE_ID);
    });
  }

  /** Back to the help as it was, with the focus on the button that opened the shortcuts. */
  protected closeShortcuts(): void {
    this.switchView(false, (scroller) => {
      scroller.scrollTo({ top: this.helpScrollTop });
      this.focus(SHORTCUTS_GO_ID);
    });
  }

  private switchView(shortcuts: boolean, then: (scroller: HTMLElement) => void): void {
    this.showingShortcuts.set(shortcuts);
    afterNextRender(() => then(this.scroller()), { injector: this.injector });
  }

  /** What scrolls in the panel: its content, under the header, always in the template. */
  private scroller(): HTMLElement {
    return this.host.querySelector('mat-dialog-content') as HTMLElement;
  }

  private focus(id: string): void {
    this.host.querySelector<HTMLElement>(`#${id}`)?.focus();
  }

  protected hideFirstSteps(): void {
    this.guide.hideFirstSteps();
  }

  private row(task: GuideTask): TaskRow {
    return {
      task,
      done: isTaskDone(task, this.guide.state(), this.guide.facts()),
      unavailable: taskAvailability(task, this.guide.facts()),
    };
  }
}
