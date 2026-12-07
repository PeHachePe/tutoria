import { Component, input, output } from '@angular/core';
import { MatIcon } from '@angular/material/icon';

/**
 * The replies the tutor suggests under its last answer (7.4k4b, D-149): each one sends itself with
 * a click, as the questions of the welcome; «Otra respuesta» goes to the field, as the student may
 * always say something else.
 */
@Component({
  selector: 'app-suggested-replies',
  imports: [MatIcon],
  template: `
    <ul
      class="flex flex-wrap gap-2"
      aria-label="Respuestas sugeridas"
      i18n-aria-label="@@tutor.replies"
    >
      @for (reply of replies(); track $index) {
        <li>
          <button
            type="button"
            class="suggestion-chip"
            [disabled]="disabled()"
            (click)="pick.emit(reply)"
          >
            {{ reply }}
          </button>
        </li>
      }
      <li>
        <button type="button" class="suggestion-chip" (click)="other.emit()">
          <mat-icon class="size-4! text-[1rem]!" aria-hidden="true">edit</mat-icon>
          <span i18n="@@tutor.replies.other">Otra respuesta</span>
        </button>
      </li>
    </ul>
  `,
})
export class SuggestedReplies {
  readonly replies = input.required<readonly string[]>();
  /** The tutor still answering: nothing can be sent yet. */
  readonly disabled = input(false);

  readonly pick = output<string>();
  readonly other = output();
}
