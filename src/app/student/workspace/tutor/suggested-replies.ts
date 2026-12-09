import { Component, input, output } from '@angular/core';

/**
 * The replies the tutor suggests under its last answer (7.4k4b, D-149): each one sends itself with
 * a click, as the questions of the welcome. The field is always there to say something else: a
 * button «Otra respuesta» only moved the focus to it, and it went in the 7.4i5.
 */
@Component({
  selector: 'app-suggested-replies',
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
    </ul>
  `,
})
export class SuggestedReplies {
  readonly replies = input.required<readonly string[]>();
  /** The tutor still answering: nothing can be sent yet. */
  readonly disabled = input(false);

  readonly pick = output<string>();
}
