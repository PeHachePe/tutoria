import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, input } from '@angular/core';

import { CodeBlock } from '../code-block/code-block';
import { splitCodeBlocks } from '../split-code-blocks';
import { splitInlineCode, type TextPart } from '../split-inline-code';
import { spokenRange } from './spoken-range';

/** A piece of text, and whether it is in the sentence the tutor says now. */
interface ShownPiece extends TextPart {
  readonly spoken: boolean;
}

/** Between two paragraphs, for the sentences: one never runs from one into the next. */
const PARAGRAPH_BREAK = '\n';

/**
 * An answer of the tutor: its paragraphs, keeping their line breaks, with the `inline code` in
 * monospace, and its blocks of code, such as the empty skeleton of the function (2.5d), each with
 * «Copiar». While it arrives, a caret blinks after its last words. While the voice says it, the
 * sentence that sounds is highlighted (7.4n7a), only to the eye: a screen reader already hears it.
 */
@Component({
  selector: 'app-tutor-message',
  imports: [CodeBlock, NgTemplateOutlet],
  template: `
    @for (part of parts(); track $index; let last = $last) {
      @if (part.kind === 'block') {
        <app-code-block class="my-2" [code]="part.code" [language]="part.language" />
      } @else {
        <p class="whitespace-pre-line">
          @for (piece of part.pieces; track $index) {
            @if (piece.code) {
              <code
                class="rounded px-1 font-mono text-[0.9em]"
                [class]="piece.spoken ? spokenClasses : 'bg-surface-container'"
                >{{ piece.text }}</code
              >
            } @else {
              <!-- In its own element, so no space of this template sneaks in beside the code -->
              <span [class]="piece.spoken ? spokenClasses : ''">{{ piece.text }}</span>
            }
          }
          @if (typing() && last) {
            <ng-container [ngTemplateOutlet]="caret" />
          }
        </p>
      }
    }
    @if (typing() && !endsInText()) {
      <ng-container [ngTemplateOutlet]="caret" />
    }
    <ng-template #caret>
      <span
        class="ms-0.5 inline-block h-[1em] w-0.5 animate-tutor-caret bg-current align-text-bottom motion-reduce:animate-none"
        aria-hidden="true"
        data-testid="tutor-caret"
      ></span>
    </ng-template>
  `,
  host: { class: 'flex flex-col gap-1' },
})
export class TutorMessage {
  readonly text = input.required<string>();
  /** Still arriving: the caret shows where the next words will go. */
  readonly typing = input(false);
  /** The sentences of this answer the voice has said, the last one sounding (TutorSpeaker.said). */
  readonly spoken = input<readonly string[]>([]);

  protected readonly spokenClasses =
    'rounded-sm bg-tertiary text-on-tertiary box-decoration-clone transition-colors motion-reduce:transition-none';

  protected readonly parts = computed(() => {
    const parts = splitCodeBlocks(this.text()).map((part) =>
      part.kind === 'block' ? part : { ...part, pieces: splitInlineCode(part.text) },
    );
    const texts = parts.flatMap((part) =>
      part.kind === 'block' ? [] : [...part.pieces.map((piece) => piece.text), PARAGRAPH_BREAK],
    );
    const range = spokenRange(texts, this.spoken());
    let offset = 0;
    return parts.map((part) => {
      if (part.kind === 'block') return part;
      const pieces = part.pieces.flatMap((piece) => {
        const start = offset;
        offset += piece.text.length;
        return marked(piece, start, range);
      });
      offset += PARAGRAPH_BREAK.length;
      return { ...part, pieces };
    });
  });

  protected readonly endsInText = computed(() => this.parts().at(-1)?.kind === 'text');
}

/** The piece that starts at `start`, split where the sentence that sounds starts or ends in it. */
function marked(
  piece: TextPart,
  start: number,
  range: readonly [number, number] | null,
): ShownPiece[] {
  const end = start + piece.text.length;
  if (!range || range[1] <= start || range[0] >= end) return [{ ...piece, spoken: false }];
  const from = Math.max(range[0], start) - start;
  const to = Math.min(range[1], end) - start;
  return [
    { ...piece, text: piece.text.slice(0, from), spoken: false },
    { ...piece, text: piece.text.slice(from, to), spoken: true },
    { ...piece, text: piece.text.slice(to), spoken: false },
  ].filter((each) => each.text !== '');
}
