import { Component, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';

/**
 * What the student said of an answer of the tutor (7.4i4, D-152), as the teacher reads it in the
 * detail of the attempt (ficha 07) and in their page (ficha 14). A fact, without a judgement of
 * anybody (D-054): an icon and its words, never colour alone.
 */
@Component({
  selector: 'app-answer-rating-mark',
  imports: [MatIcon],
  template: `
    <span class="inline-flex items-center gap-1">
      <mat-icon class="size-4! text-[1rem]!" aria-hidden="true">{{
        helpful() ? 'thumb_up' : 'thumb_down'
      }}</mat-icon>
      @if (helpful()) {
        <ng-container i18n="@@rating.mark.yes">Le sirvió</ng-container>
      } @else {
        <ng-container i18n="@@rating.mark.no">No le sirvió</ng-container>
      }
    </span>
  `,
})
export class AnswerRatingMark {
  readonly helpful = input.required<boolean>();
}
