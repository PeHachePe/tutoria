import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';

import { GUIDE_ANCHORS, GuideAnchor } from '../../core/guide/guide-anchor';
import { LanguageService } from '../../core/i18n/language-service';
import { ShownData } from '../../shared/shown-data/shown-data';
import type { TutorReport } from '../../data/tutor-report';
import { MAX_HINT_LEVEL, type ToolResult } from '../../data/tutor';
import { languageName, reportPlace, turnOpening } from './report-labels';
import { TutorReportsStore } from './tutor-reports-store';

/**
 * A report of «Informar de un problema» whole (7.4k5, D-148): who sent it, from where, with what, what
 * they wrote and each turn as they saw it, with the version of the prompt, the model, the queries
 * and the actions, to find what went wrong; what the tutor drew, drawn again with its data
 * (7.4k4b). «Marcar como revisado» closes it with the time it was reviewed. What the student's app
 * wrote is shown as text, never as markup.
 */
@Component({
  selector: 'app-tutor-report-dialog',
  imports: [
    DatePipe,
    MatDialogTitle,
    MatDialogContent,
    MatDialogActions,
    MatDialogClose,
    MatButton,
    MatIcon,
    GuideAnchor,
    ShownData,
  ],
  template: `
    <h2 mat-dialog-title i18n="@@tutorReports.detail.title">
      Informe de {{ report.student.name }}
    </h2>
    <mat-dialog-content>
      <div class="flex flex-col gap-4">
        <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-body-medium">
          <dt class="text-on-surface-variant" i18n="@@tutorReports.detail.sentAt">Enviado</dt>
          <dd>{{ report.createdAt | date: 'medium' }}</dd>
          <dt class="text-on-surface-variant" i18n="@@tutorReports.detail.place">Dónde</dt>
          <dd>{{ place }}</dd>
          @if (report.attemptId; as attemptId) {
            <dt class="text-on-surface-variant" i18n="@@tutorReports.detail.attempt">Intento</dt>
            <dd class="font-mono text-body-small break-all">{{ attemptId }}</dd>
          }
          <dt class="text-on-surface-variant" i18n="@@tutorReports.detail.language">Idioma</dt>
          <dd>{{ language }}</dd>
          <dt class="text-on-surface-variant" i18n="@@tutorReports.detail.version">Versión</dt>
          <dd>{{ report.appVersion }}</dd>
          <dt class="text-on-surface-variant" i18n="@@tutorReports.detail.browser">Navegador</dt>
          <dd class="text-body-small break-words">{{ report.browser }}</dd>
          <dt class="text-on-surface-variant" i18n="@@tutorReports.detail.reviewed">Revisado</dt>
          <dd>
            @if (reviewedAt(); as reviewed) {
              {{ reviewed | date: 'medium' }}
            } @else {
              <ng-container i18n="@@tutorReports.detail.notReviewed">Todavía no</ng-container>
            }
          </dd>
        </dl>

        <section aria-labelledby="report-comment" class="flex flex-col gap-1">
          <h3 id="report-comment" class="text-title-small" i18n="@@tutorReports.detail.comment">
            Qué ha pasado
          </h3>
          @if (report.comment; as comment) {
            <p class="text-body-medium whitespace-pre-wrap">{{ comment }}</p>
          } @else {
            <p class="text-body-medium text-on-surface-variant" i18n="@@tutorReports.noComment">
              Sin comentario
            </p>
          }
        </section>

        <section aria-labelledby="report-turns" class="flex flex-col gap-2">
          <h3 id="report-turns" class="text-title-small" i18n="@@tutorReports.detail.turns">
            La conversación
          </h3>
          <ol class="flex flex-col gap-3">
            @for (turn of report.turns; track $index) {
              <li class="flex flex-col gap-1 rounded-xl bg-surface-container p-3">
                <p class="text-label-medium text-on-surface-variant">
                  {{ turn.at | date: 'short' }}
                  @if (turn.promptVersion) {
                    · {{ turn.promptVersion }}
                  }
                  @if (turn.model) {
                    · {{ turn.model }}
                  }
                </p>
                @if (turn.studentMessage !== null) {
                  <p class="text-body-medium whitespace-pre-wrap">
                    <span class="font-medium" i18n="@@tutorReports.turn.student">Alumno:</span>
                    {{ turn.studentMessage }}
                  </p>
                } @else {
                  <p class="text-body-medium text-on-surface-variant">{{ opening(turn) }}</p>
                }
                @if (turn.failed) {
                  <p class="text-body-medium text-error" i18n="@@tutorReports.turn.failed">
                    La respuesta no llegó.
                  </p>
                } @else {
                  <p class="text-body-medium whitespace-pre-wrap">
                    <span class="font-medium">
                      @if (turn.hintLevel === null) {
                        <ng-container i18n="@@tutorReports.turn.tutor">Tutor:</ng-container>
                      } @else {
                        <ng-container i18n="@@tutorReports.turn.tutorLevel"
                          >Tutor (pista {{ turn.hintLevel }} de {{ maxHintLevel }}):</ng-container
                        >
                      }
                    </span>
                    {{ turn.answer }}
                  </p>
                }
                @if (turn.queries.length > 0) {
                  <p class="flex flex-wrap gap-x-1 text-body-small">
                    <span class="text-on-surface-variant" i18n="@@tutorReports.turn.queries"
                      >Consultas:</span
                    >
                    <span class="font-mono">{{ turn.queries.join(', ') }}</span>
                  </p>
                }
                <!-- What the model got: wrong data or a wrong answer -->
                @if (turn.results; as results) {
                  <details class="text-body-small">
                    <summary class="cursor-pointer text-primary" i18n="@@tutorReports.turn.results">
                      Lo que devolvió
                    </summary>
                    <pre
                      class="mt-1 max-h-64 overflow-auto rounded-lg bg-surface-container-high p-2 font-mono text-body-small whitespace-pre-wrap break-all"
                      tabindex="0"
                      >{{ resultsOf(results) }}</pre>
                  </details>
                }
                @for (action of turn.actions; track $index) {
                  <p class="flex flex-wrap gap-x-1 text-body-small">
                    <span class="text-on-surface-variant" i18n="@@tutorReports.turn.action"
                      >Acción ({{ action.status }}):</span
                    >
                    <span class="font-mono break-all"
                      >{{ action.name }} {{ argumentsOf(action.arguments) }}</span
                    >
                  </p>
                  <!-- What the student saw drawn: the same piece, with the data it had (7.4k4b) -->
                  @if (action.data !== undefined) {
                    <app-shown-data [call]="action" />
                  }
                }
              </li>
            }
          </ol>
        </section>
        @if (failure()) {
          <p class="text-body-medium text-error" role="alert" i18n="@@tutorReports.review.failed">
            No se ha podido marcar como revisado. Inténtalo de nuevo.
          </p>
        }
      </div>
    </mat-dialog-content>
    <mat-dialog-actions>
      <button matButton type="button" [mat-dialog-close]="reviewedAt()" i18n="@@tutorReports.close">
        Cerrar
      </button>
      @if (!reviewedAt()) {
        <button
          matButton="filled"
          type="button"
          [disabled]="reviewing()"
          [appGuideAnchor]="anchors.reportsReview"
          (click)="review()"
        >
          <mat-icon aria-hidden="true">done</mat-icon>
          @if (reviewing()) {
            <span i18n="@@tutorReports.reviewing">Marcando…</span>
          } @else {
            <span i18n="@@tutorReports.review">Marcar como revisado</span>
          }
        </button>
      }
    </mat-dialog-actions>
  `,
})
export class TutorReportDialog {
  protected readonly anchors = GUIDE_ANCHORS;
  protected readonly report = inject<TutorReport>(MAT_DIALOG_DATA);
  private readonly store = inject(TutorReportsStore);
  private readonly ref = inject<MatDialogRef<TutorReportDialog, string | null>>(MatDialogRef);
  private readonly locale = inject(LanguageService).locale;

  protected readonly maxHintLevel = MAX_HINT_LEVEL;
  protected readonly place = reportPlace(this.report, this.locale);
  protected readonly language = languageName(this.report.language);
  protected readonly opening = turnOpening;

  private readonly reviewedState = signal(this.report.reviewedAt);
  protected readonly reviewedAt = this.reviewedState.asReadonly();
  protected readonly reviewing = signal(false);
  protected readonly failure = signal(false);

  /** What the queries gave, as JSON to read: each one with its arguments. */
  protected resultsOf(results: readonly ToolResult[]): string {
    return JSON.stringify(results, null, 2);
  }

  /** The arguments of an action as JSON, as the tutor asked for it; none if it took none. */
  protected argumentsOf(args: Readonly<Record<string, unknown>>): string {
    return Object.keys(args).length === 0 ? '' : JSON.stringify(args);
  }

  /** «Marcar como revisado»: the list and the menu show it at once, and the dialog closes. */
  protected async review(): Promise<void> {
    this.reviewing.set(true);
    this.failure.set(false);
    try {
      const reviewedAt = await this.store.review(this.report.id);
      this.reviewedState.set(reviewedAt);
      this.ref.close(reviewedAt);
    } catch {
      this.failure.set(true);
    } finally {
      this.reviewing.set(false);
    }
  }
}
