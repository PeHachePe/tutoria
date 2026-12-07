import { Component, inject, signal } from '@angular/core';
import { form, FormField, FormRoot, maxLength } from '@angular/forms/signals';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatError, MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';

import { provideFormFieldDefaults } from '../../../core/form-field-defaults';
import { DataError } from '../../../data/data-error';
import { MAX_REPORT_COMMENT_LENGTH, type TutorReportDraft } from '../../../data/tutor-report';
import { TutorService } from '../../../data/tutor-service';
import { focusFirstError } from '../../../shared/focus-first-error';

/** What the dialog says will be sent, and how to make the report with the comment. */
export interface ReportDialogData {
  /** The general conversation, which only the student saw until now (D-145). */
  readonly general: boolean;
  /** The title of the exercise, as the screen shows it; none in the general conversation. */
  readonly exerciseTitle?: string;
  /** How many turns go: the latest ones, up to `REPORT_TURNS`. */
  readonly turnCount: number;
  /** The report with what the student wrote, made when it is sent. */
  readonly draft: (comment: string) => TutorReportDraft;
}

/** Why it was not sent, under the form. */
function failureMessage(error: unknown): string {
  switch (error instanceof DataError ? error.kind : 'unknown') {
    case 'rate_limited':
      return $localize`:@@tutorReport.failure.rateLimited:Has enviado muchos informes hoy. Vuelve a probar mañana.`;
    case 'network':
      return $localize`:@@tutorReport.failure.network:Sin conexión: comprueba la red e inténtalo de nuevo.`;
    default:
      return $localize`:@@tutorReport.failure.generic:No se ha podido enviar. Inténtalo de nuevo.`;
  }
}

/**
 * «Informar de un problema» (7.4k5, D-145, D-148): an optional «¿Qué ha pasado?» and, before sending,
 * all that goes and who will read it. Closes with true once sent.
 */
@Component({
  selector: 'app-report-dialog',
  imports: [
    FormRoot,
    FormField,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatButton,
    MatFormField,
    MatLabel,
    MatHint,
    MatError,
    MatInput,
    MatIcon,
  ],
  providers: [provideFormFieldDefaults()],
  template: `
    <h2 mat-dialog-title i18n="@@tutorReport.title">Informar de un problema</h2>
    <form [formRoot]="reportForm">
      <mat-dialog-content>
        <div class="app-form-dialog flex flex-col gap-3">
          <p class="text-body-medium" i18n="@@tutorReport.intro">
            Si el tutor ha respondido algo raro, equivocado o que no te ayuda, cuéntanoslo para
            mejorarlo.
          </p>
          <mat-form-field subscriptSizing="dynamic">
            <mat-label i18n="@@tutorReport.comment">¿Qué ha pasado?</mat-label>
            <textarea matInput rows="3" [formField]="reportForm.comment"></textarea>
            <mat-hint i18n="@@tutorReport.comment.hint">Opcional</mat-hint>
            @if (reportForm.comment().errors()[0]; as error) {
              <mat-error>{{ error.message }}</mat-error>
            }
          </mat-form-field>
          <section aria-labelledby="report-sent" class="flex flex-col gap-1">
            <h3 id="report-sent" class="text-title-small" i18n="@@tutorReport.sent">
              Lo que se envía
            </h3>
            <ul class="ms-5 list-disc text-body-medium">
              <li i18n="@@tutorReport.sent.turns">
                {data.turnCount, plural,
                  =1 {El último turno}
                  other {Los últimos {{ data.turnCount }} turnos}
                }
                de esta conversación: lo que preguntaste, lo que respondió el tutor, lo que consultó
                de tus datos y lo que obtuvo, y los botones que te ofreció.
              </li>
              <li i18n="@@tutorReport.sent.answeredBy">
                Con qué instrucciones y qué modelo de IA respondió cada vez.
              </li>
              @if (data.exerciseTitle; as title) {
                <li i18n="@@tutorReport.sent.exercise">
                  El ejercicio («{{ title }}») y tu intento, sin tu código.
                </li>
              } @else {
                <li i18n="@@tutorReport.sent.page">La página en la que estás.</li>
              }
              <li i18n="@@tutorReport.sent.app">
                El idioma, la versión de TutorIA y tu navegador.
              </li>
            </ul>
          </section>
          <p class="text-body-medium" i18n="@@tutorReport.readers">
            Lo leerá la administración, que se ocupa del tutor. Nadie de tu clase lo verá.
          </p>
          @if (data.general) {
            <p
              class="flex gap-2 rounded-lg bg-secondary-container p-3 text-body-medium text-on-secondary-container"
            >
              <mat-icon class="shrink-0" aria-hidden="true">info</mat-icon>
              <span i18n="@@tutorReport.general"
                >Esta conversación solo la veías tú. Al enviar el informe, la administración leerá
                estos turnos.</span
              >
            </p>
          }
          @if (failure(); as message) {
            <p class="text-body-medium text-error" role="alert">{{ message }}</p>
          }
        </div>
      </mat-dialog-content>
      <mat-dialog-actions>
        <button matButton type="button" mat-dialog-close i18n="@@tutorReport.cancel">
          Cancelar
        </button>
        <button matButton="filled" type="submit" [disabled]="reportForm().submitting()">
          @if (reportForm().submitting()) {
            <span i18n="@@tutorReport.sending">Enviando…</span>
          } @else {
            <span i18n="@@tutorReport.send">Enviar</span>
          }
        </button>
      </mat-dialog-actions>
    </form>
  `,
})
export class ReportDialog {
  protected readonly data = inject<ReportDialogData>(MAT_DIALOG_DATA);
  private readonly tutor = inject(TutorService);
  private readonly ref = inject<MatDialogRef<ReportDialog, boolean>>(MatDialogRef);

  protected readonly failure = signal<string | null>(null);

  protected readonly reportForm = form(
    signal({ comment: '' }),
    (path) => {
      maxLength(path.comment, MAX_REPORT_COMMENT_LENGTH, {
        message: $localize`:@@tutorReport.error.long:Como mucho ${MAX_REPORT_COMMENT_LENGTH}:max: caracteres`,
      });
    },
    {
      submission: {
        onInvalid: focusFirstError,
        action: async (field) => {
          this.failure.set(null);
          try {
            await this.tutor.report(this.data.draft(field().value().comment));
            this.ref.close(true);
          } catch (error) {
            this.failure.set(failureMessage(error));
          }
          return undefined;
        },
      },
    },
  );
}
