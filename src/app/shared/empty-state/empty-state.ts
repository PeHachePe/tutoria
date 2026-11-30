import { Component, input } from '@angular/core';

/** The heading levels an empty state takes: under the title of the screen, or of a section. */
export type EmptyStateLevel = 2 | 3;

/**
 * Empty state of a screen or a zone (5.4): a short title and what the user can expect, with an
 * optional illustration projected inside, such as the mascot, and an optional way out under the
 * text, marked `emptyStateAction` («Quitar los filtros», 4.3). The title is a heading, so a screen
 * reader finds it among the headings of the screen (7.1d): a level 2 under the title of the
 * screen, or a 3 inside one of its sections.
 */
@Component({
  selector: 'app-empty-state',
  template: `
    <ng-content />
    @if (level() === 3) {
      <h3 class="text-title-medium">{{ heading() }}</h3>
    } @else {
      <h2 class="text-title-medium">{{ heading() }}</h2>
    }
    @if (text(); as text) {
      <p class="max-w-prose text-body-medium text-on-surface-variant">{{ text }}</p>
    }
    <ng-content select="[emptyStateAction]" />
  `,
  host: {
    class: 'flex flex-col items-center gap-2 rounded-xl bg-panel px-6 py-10 text-center',
  },
})
export class EmptyState {
  readonly heading = input.required<string>();
  readonly text = input<string>();
  readonly level = input<EmptyStateLevel>(2);
}
