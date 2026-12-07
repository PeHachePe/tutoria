import {
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  resource,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormField, MatLabel, MatPrefix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatPaginator, type PageEvent } from '@angular/material/paginator';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { SUBJECT_PARAMS } from '../../core/app-paths';
import { GUIDE_ANCHORS, GuideAnchor } from '../../core/guide/guide-anchor';
import { LanguageService } from '../../core/i18n/language-service';
import { AdminService, type SubjectDraft } from '../../data/admin-service';
import type { Subject } from '../../data/subject';
import { EmptyState } from '../../shared/empty-state/empty-state';
import { LoadError } from '../../shared/load-error/load-error';
import { pageOf } from '../../shared/page-of';
import { LoadingSkeleton } from '../../shared/skeleton/loading-skeleton';
import { Skeleton } from '../../shared/skeleton/skeleton';
import { SubjectDialog, type SubjectDialogData } from './subject-dialog';
import { filterSubjects, SUBJECTS_PAGE_SIZE, subjectRows } from './subject-list';

/** Rows drawn while the subjects load. */
const SKELETON_ROWS = [0, 1, 2];

/**
 * «Asignaturas» (/admin/asignaturas, ficha 17, 2.5c, D-148): the subjects of the groups, which the
 * teachers choose for their classes, with their name in each language. They were a section of
 * Sistema until 7.4k5: they are content of the centre, not a setting, and grow with it. The search
 * and the page live in the URL, as in Usuarios.
 */
@Component({
  selector: 'app-subjects-page',
  imports: [
    MatButton,
    MatFormField,
    MatLabel,
    MatPrefix,
    MatInput,
    MatIcon,
    MatPaginator,
    EmptyState,
    LoadError,
    LoadingSkeleton,
    Skeleton,
    GuideAnchor,
  ],
  templateUrl: './subjects-page.html',
})
export class SubjectsPage {
  /** The search and the page, from 1, from the query parameters of the URL. */
  readonly buscar = input<string>();
  readonly pagina = input<string>();

  private readonly admin = inject(AdminService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly locale = inject(LanguageService).locale;

  protected readonly anchors = GUIDE_ANCHORS;
  protected readonly skeletonRows = SKELETON_ROWS;
  protected readonly pageSize = SUBJECTS_PAGE_SIZE;
  private readonly searchInput = viewChild<ElementRef<HTMLInputElement>>('searchInput');

  protected readonly subjects = resource({ loader: () => this.admin.listSubjects() });

  /** The subjects, changed in place after each save until the next load. */
  private readonly subjectList = linkedSignal<Subject[]>(() =>
    this.subjects.hasValue() ? this.subjects.value() : [],
  );

  /** The first load: a reload keeps the list in sight. */
  protected readonly firstLoad = computed(
    () => this.subjects.isLoading() && this.subjectList().length === 0,
  );

  protected readonly total = computed(() => this.subjectList().length);
  protected readonly hasSubjects = computed(() => this.total() > 0);

  protected readonly search = computed(() => this.buscar() ?? '');

  /** Those of the search, by name: how many, and what the paginator counts. */
  protected readonly matching = computed(() =>
    subjectRows(filterSubjects(this.subjectList(), this.search()), this.locale),
  );

  /** The page asked for in the URL, or the last one if the list shrank under it. */
  protected readonly page = computed(() =>
    pageOf(this.matching(), Number(this.pagina() ?? 1) - 1, SUBJECTS_PAGE_SIZE),
  );

  protected editLabel(name: string): string {
    return $localize`:@@subjects.editLabel:Editar ${name}:name:`;
  }

  protected onSearch(event: Event): void {
    const text = (event.target as HTMLInputElement).value;
    this.navigate({ [SUBJECT_PARAMS.search]: text.trim() === '' ? null : text });
  }

  /** All of them again; the focus goes to the search, as the button that cleared it is gone. */
  protected clearSearch(): void {
    this.navigate({ [SUBJECT_PARAMS.search]: null });
    this.searchInput()?.nativeElement.focus();
  }

  /** The next page starts at its first subject, so the focus goes back to the list (5.4). */
  protected goToPage(event: PageEvent, list: HTMLElement): void {
    void this.router.navigate([], {
      queryParams: { [SUBJECT_PARAMS.page]: event.pageIndex === 0 ? null : event.pageIndex + 1 },
      queryParamsHandling: 'merge',
    });
    list.scrollTop = 0;
    list.focus();
  }

  protected async createSubject(): Promise<void> {
    const created = await this.openDialog(null);
    if (created) this.snackBar.open($localize`:@@subjects.created:Asignatura creada`);
  }

  protected async editSubject(subject: Subject): Promise<void> {
    const saved = await this.openDialog(subject);
    if (saved) this.snackBar.open($localize`:@@subjects.saved:Asignatura guardada`);
  }

  /** A new search starts again at the first page: the one shown may not exist with it. */
  private navigate(queryParams: Record<string, string | null>): void {
    void this.router.navigate([], {
      queryParams: { ...queryParams, [SUBJECT_PARAMS.page]: null },
      queryParamsHandling: 'merge',
      // Typing a search should not fill the history with one entry per letter
      replaceUrl: true,
    });
  }

  private async openDialog(subject: Subject | null): Promise<boolean> {
    const save = async (draft: SubjectDraft): Promise<void> => {
      const savedSubject = await this.admin.saveSubject(draft);
      this.subjectList.update((list) => [
        ...list.filter((other) => other.id !== savedSubject.id),
        savedSubject,
      ]);
    };
    const ref = this.dialog.open<SubjectDialog, SubjectDialogData, boolean>(SubjectDialog, {
      data: { subject, subjects: this.subjectList(), locale: this.locale, save },
      injector: this.injector,
    });
    return (await firstValueFrom(ref.afterClosed())) === true;
  }
}
