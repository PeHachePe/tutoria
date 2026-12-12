import { Component, computed, inject, input } from '@angular/core';
import { type Params, RouterLink } from '@angular/router';

import { LanguageService } from '../../core/i18n/language-service';

/** A link of the list: what it says and where it goes. */
export interface ListLink {
  readonly id: string;
  readonly label: string;
  readonly path: string;
  readonly queryParams?: Params;
  /** The language of the label when it is not that of the interface, such as an exercise's title. */
  readonly lang?: string | null;
}

/** A piece of the sentence: a link, or the commas and «y» between them. */
type Part = { readonly link: ListLink } | { readonly text: string };

/**
 * Links in a sentence, as the language joins a list: «Ana López, Bruno Gil y Carla Ruiz», each name
 * a link (7.4j). Underlined, as they sit in running text and the colour alone would not tell them
 * apart (WCAG 1.4.1).
 */
@Component({
  selector: 'app-link-list',
  imports: [RouterLink],
  template: `@for (part of parts(); track $index) {
    @if ('link' in part) {
      <a
        class="text-primary underline underline-offset-2 hover:decoration-2"
        [routerLink]="part.link.path"
        [queryParams]="part.link.queryParams"
        queryParamsHandling="merge"
        [attr.lang]="part.link.lang"
        >{{ part.link.label }}</a
      >
    } @else {
      <!-- Alone in its container, so no space of the template sticks to the commas -->
      <ng-container>{{ part.text }}</ng-container>
    }
  }`,
})
export class LinkList {
  private readonly locale = inject(LanguageService).locale;

  readonly links = input.required<readonly ListLink[]>();

  protected readonly parts = computed((): Part[] => {
    const links = this.links();
    let next = 0;
    return new Intl.ListFormat(this.locale, { type: 'conjunction' })
      .formatToParts(links.map(({ label }) => label))
      .map((part) => (part.type === 'element' ? { link: links[next++] } : { text: part.value }));
  });
}
