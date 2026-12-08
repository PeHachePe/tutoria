import { afterNextRender, Component, computed, DestroyRef, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatToolbar } from '@angular/material/toolbar';
import { isActive, Router, RouterLink, RouterOutlet } from '@angular/router';

import { AuthStore } from '../../auth/auth-store';
import { APP_PATHS, SEGMENTS } from '../../core/app-paths';
import { GUIDE_ANCHORS, GuideAnchor } from '../../core/guide/guide-anchor';
import { GuideStore } from '../../core/guide/guide-store';
import { HelpButton } from '../../core/guide/help-button/help-button';
import { Brand } from '../../shared/brand/brand';
import { LanguageMenu } from '../../shared/language-menu/language-menu';
import type { NavLink } from '../../shared/nav-link';
import { SkipLink } from '../../shared/skip-link/skip-link';
import { ThemeMenu } from '../../shared/theme-menu/theme-menu';
import { UserMenu } from '../../shared/user-menu/user-menu';
import { ReactionOverlay } from '../../shared/reactions/reaction-overlay';
import { FloatingTutor } from '../floating-tutor/floating-tutor';
import { EXAM_MODE } from '../exam-mode/exam-mode';
import { ExamModeNotice } from '../exam-mode/exam-mode-notice';
import { MASCOT_OPEN } from '../floating-tutor/mascot-open';
import { DataNoticeDialog } from '../registered-data/data-notice-dialog';
import { SettingsStore } from '../settings/settings-store';
import { studentGuide } from '../student-guide';
import { TutorStore } from '../workspace/tutor-store';

/** Settings and registered data live in the user menu: the bar keeps room for the exercise. */
const ACCOUNT_LINKS: readonly NavLink[] = [
  {
    path: APP_PATHS.student.settings,
    label: $localize`:@@nav.settings:Ajustes`,
    icon: 'settings',
    guideAnchor: GUIDE_ANCHORS.menuSettings,
  },
  {
    path: APP_PATHS.student.data,
    label: $localize`:@@nav.myData:Datos registrados`,
    icon: 'shield_person',
    guideAnchor: GUIDE_ANCHORS.menuRegisteredData,
  },
];

/** Pages to read (catalog, settings): a comfortable line length. */
export const READING_PAGE_CLASS = 'max-w-6xl';

/** The workspace: the editor needs the room of wide screens, as in the prototype (figure 17). */
export const WIDE_PAGE_CLASS = 'max-w-[100rem]';

/** Shell of the student area (2.2): brand top bar, as in the prototypes (figures 7–10). */
@Component({
  selector: 'app-student-layout',
  imports: [
    MatToolbar,
    RouterLink,
    RouterOutlet,
    Brand,
    GuideAnchor,
    HelpButton,
    LanguageMenu,
    ThemeMenu,
    SkipLink,
    UserMenu,
    FloatingTutor,
    ReactionOverlay,
    ExamModeNotice,
  ],
  templateUrl: './student-layout.html',
})
export class StudentLayout {
  private readonly router = inject(Router);

  protected readonly catalogPath = APP_PATHS.student.catalog;
  protected readonly anchors = GUIDE_ANCHORS;
  protected readonly readingPageClass = READING_PAGE_CLASS;
  protected readonly widePageClass = WIDE_PAGE_CLASS;

  /** Only the catalog is the current page of the link (`aria-current`). */
  protected readonly onCatalog = isActive(this.catalogPath, this.router, {
    paths: 'exact',
    queryParams: 'ignored',
    fragment: 'ignored',
    matrixParams: 'ignored',
  });

  /** An exercise belongs to «Ejercicios»: the link stays highlighted, so the student knows where they are. */
  protected readonly onExercise = isActive(
    `${this.catalogPath}/${SEGMENTS.student.exercise}`,
    this.router,
    {
      paths: 'subset',
      queryParams: 'ignored',
      fragment: 'ignored',
      matrixParams: 'ignored',
    },
  );

  protected readonly inExercises = computed(() => this.onCatalog() || this.onExercise());
  protected readonly accountLinks = ACCOUNT_LINKS;

  private readonly settings = inject(SettingsStore);
  /** During an exam there is no mascot: it would answer what the tutor does not (D-137, D-150). */
  protected readonly examMode = inject(EXAM_MODE);
  /**
   * The mascot with the general conversation (7.4k, D-138), unless the student hid it; never in an
   * exercise, which has the tutor of its own.
   */
  protected readonly mascot = computed(
    () => this.settings.mascotEverywhere() && !this.examMode.on() && !this.onExercise(),
  );
  /** Open or folded, as it was in the exercise the student comes from (7.4k3, D-146). */
  protected readonly mascotOpen = inject(MASCOT_OPEN);
  /** The general conversation, whose reactions play over the screen (1.8). */
  protected readonly tutor = inject(TutorStore);
  protected readonly reactionMode = this.settings.reactions;
  protected readonly reactionEmojis = this.settings.reactionEmojis;

  constructor() {
    // The guided help of the student: its tasks, welcome and beacons (2.12)
    inject(GuideStore).use(studentGuide());
    const auth = inject(AuthStore);
    const dialog = inject(MatDialog);
    const destroyRef = inject(DestroyRef);
    // The notice on the registered data, before working (RF-07): on any page of the area, so a link
    // straight to an exercise shows it too. The data page counts as seen, so it does not cover it.
    afterNextRender(() => {
      if (auth.privacyNoticeSeen()) return;
      const notice = dialog.open(DataNoticeDialog, { disableClose: true, autoFocus: 'dialog' });
      // It goes with the area: Material only closes dialogs on the browser's back and forward, and
      // a session ended in another tab sends the page to the login with the notice still open
      destroyRef.onDestroy(() => notice.close());
    });
  }
}
