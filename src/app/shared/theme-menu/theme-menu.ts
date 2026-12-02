import { Component, computed, inject } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatDivider } from '@angular/material/divider';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatTooltip } from '@angular/material/tooltip';

import {
  PALETTE_OPTIONS,
  THEME_OPTIONS,
  ThemeMode,
  ThemePalette,
  ThemeService,
} from '../../core/theme-service';
import { GUIDE_ANCHORS, GuideAnchor } from '../../core/guide/guide-anchor';

const ICON_BY_MODE = new Map(THEME_OPTIONS.map((option) => [option.mode, option.icon]));

/**
 * Light, dark or system mode and the colour palette (7.3), in the bar of the login and of the
 * shells: an icon button that shows the current mode and opens a menu with the three modes and the
 * palettes, the current ones highlighted and checked (theme.scss).
 */
@Component({
  selector: 'app-theme-menu',
  imports: [
    GuideAnchor,
    MatDivider,
    MatIconButton,
    MatIcon,
    MatMenu,
    MatMenuItem,
    MatMenuTrigger,
    MatTooltip,
  ],
  template: `
    <button
      matIconButton
      type="button"
      aria-label="Cambiar el tema"
      i18n-aria-label="@@theme.button"
      matTooltip="Tema"
      i18n-matTooltip="@@theme.group"
      [matMenuTriggerFor]="menu"
      [appGuideAnchor]="anchors.themeMenu"
    >
      <mat-icon>{{ currentIcon() }}</mat-icon>
    </button>
    <mat-menu #menu="matMenu" xPosition="before">
      <div role="group" aria-label="Modo" i18n-aria-label="@@theme.modes">
        @for (option of options; track option.mode) {
          <button
            mat-menu-item
            type="button"
            role="menuitemradio"
            [attr.aria-checked]="mode() === option.mode"
            (click)="setMode(option.mode)"
          >
            <mat-icon>{{ option.icon }}</mat-icon>
            <span class="flex w-full items-center justify-between gap-4">
              {{ option.label }}
              @if (mode() === option.mode) {
                <mat-icon>check</mat-icon>
              }
            </span>
          </button>
        }
      </div>
      <mat-divider />
      <div role="group" aria-label="Color" i18n-aria-label="@@theme.palettes">
        @for (option of palettes; track option.palette) {
          <button
            mat-menu-item
            type="button"
            role="menuitemradio"
            [attr.aria-checked]="palette() === option.palette"
            (click)="setPalette(option.palette)"
          >
            <span class="flex w-full items-center justify-between gap-4">
              <span class="flex items-center gap-4">
                <span class="flex size-6 items-center justify-center" aria-hidden="true">
                  <span class="size-4 rounded-full" [class]="option.swatch"></span>
                </span>
                {{ option.label }}
              </span>
              @if (palette() === option.palette) {
                <mat-icon>check</mat-icon>
              }
            </span>
          </button>
        }
      </div>
    </mat-menu>
  `,
})
export class ThemeMenu {
  protected readonly anchors = GUIDE_ANCHORS;
  private readonly theme = inject(ThemeService);

  protected readonly options = THEME_OPTIONS;
  protected readonly mode = this.theme.mode;
  protected readonly currentIcon = computed(() => ICON_BY_MODE.get(this.mode()));
  protected readonly palettes = PALETTE_OPTIONS;
  protected readonly palette = this.theme.palette;

  protected setMode(mode: ThemeMode): void {
    this.theme.setMode(mode);
  }

  protected setPalette(palette: ThemePalette): void {
    this.theme.setPalette(palette);
  }
}
