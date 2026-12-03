import { Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatTooltip } from '@angular/material/tooltip';

import { LanguageService } from '../../core/i18n/language-service';
import { AppLocale, LANGUAGE_OPTIONS } from '../../core/i18n/locale';
import { GUIDE_ANCHORS, GuideAnchor } from '../../core/guide/guide-anchor';

/**
 * Language of the interface, in the bar of the login and of the shells: a button that says which
 * language is on (its code, «ES»; with the translate icon from `sm`) and opens the languages, the
 * current one highlighted and checked (theme.scss). Each is written in its own
 * language and with its `lang`, so a screen reader pronounces it right (WCAG 3.1.2). Choosing one
 * loads the page again in it (D-023).
 */
@Component({
  selector: 'app-language-menu',
  imports: [GuideAnchor, MatButton, MatIcon, MatMenu, MatMenuItem, MatMenuTrigger, MatTooltip],
  template: `
    <!-- The code is in the name too, so a voice user can say what they see (WCAG 2.5.3) -->
    <button
      matButton
      type="button"
      class="language-button min-w-10!"
      [attr.aria-label]="buttonLabel"
      matTooltip="Idioma"
      i18n-matTooltip="@@language.group"
      [matMenuTriggerFor]="menu"
      [appGuideAnchor]="anchors.languageMenu"
    >
      <!-- As big as the icons of the buttons beside it, not the 18 px of a text button -->
      <mat-icon class="size-6! text-[1.5rem]! max-sm:hidden!" aria-hidden="true"
        >translate</mat-icon
      >
      <span aria-hidden="true">{{ code }}</span>
    </button>
    <mat-menu #menu="matMenu" xPosition="before">
      @for (option of options; track option.locale) {
        <button
          mat-menu-item
          type="button"
          role="menuitemradio"
          [attr.lang]="option.locale"
          [attr.aria-checked]="locale === option.locale"
          (click)="setLocale(option.locale)"
        >
          <span class="flex w-full items-center justify-between gap-4">
            {{ option.label }}
            @if (locale === option.locale) {
              <mat-icon>check</mat-icon>
            }
          </span>
        </button>
      }
    </mat-menu>
  `,
})
export class LanguageMenu {
  protected readonly anchors = GUIDE_ANCHORS;
  private readonly language = inject(LanguageService);

  protected readonly options = LANGUAGE_OPTIONS;
  protected readonly locale = this.language.locale;
  /** Choosing a language loads the page again, so the code never changes while it is open. */
  protected readonly code = this.locale.toUpperCase();
  protected readonly buttonLabel = $localize`:@@language.button:Cambiar el idioma (${this.code}:code:)`;

  protected setLocale(locale: AppLocale): void {
    this.language.setLocale(locale);
  }
}
