import { Component, DestroyRef, inject, input, output, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';

/**
 * Where the audio goes when the browser transcribes in its service (2.11), before the microphone
 * opens for the first time: «Entendido» remembers it and goes on. The dictation and the call use it.
 *
 * Where the browser can download the pack of the language (7.4m, D-155), it also offers to
 * recognise on this device, saying first that it downloads a pack of several MB: the click is the one
 * Chrome asks for to download it. Once it recognises on the device, the audio no longer leaves it, so
 * there is nothing to remember: `installed` goes on. Meanwhile «Entendido» still goes on with the
 * service. No services: the page gives how to install, so the showcase shows every state.
 */
@Component({
  selector: 'app-audio-notice',
  imports: [MatButton, MatIcon],
  template: `
    <div
      role="status"
      class="flex flex-wrap items-center gap-2 rounded-lg bg-surface-container-high p-3 text-on-surface"
    >
      <mat-icon class="shrink-0 text-primary" aria-hidden="true">privacy_tip</mat-icon>
      <div class="flex min-w-40 flex-1 flex-col gap-1">
        <p class="text-body-medium" i18n="@@voice.audioNotice">
          Tu navegador envía el audio a su servicio de reconocimiento para transcribirlo. TutorIA no
          lo graba.
        </p>
        @if (install()) {
          @if (failed()) {
            <p class="text-body-small text-on-surface-variant" i18n="@@voice.audioNotice.failed">
              No se ha podido descargar. Puedes seguir con el servicio de tu navegador.
            </p>
          } @else {
            <p class="text-body-small text-on-surface-variant" i18n="@@voice.audioNotice.device">
              También puede reconocerla este equipo, sin que el audio salga de él: descarga una sola
              vez un paquete de idioma de varios MB.
            </p>
          }
        }
      </div>
      <div class="flex flex-wrap gap-2">
        @if (install() && !failed()) {
          <button
            matButton
            type="button"
            disabledInteractive
            [disabled]="installing()"
            [attr.aria-busy]="installing() || null"
            (click)="installOnDevice()"
          >
            <mat-icon>download</mat-icon>
            @if (installing()) {
              <span i18n="@@settings.voice.installing">Descargando…</span>
            } @else {
              <span i18n="@@voice.audioNotice.install">Reconocer en este equipo</span>
            }
          </button>
        }
        <button
          matButton="tonal"
          type="button"
          (click)="accepted.emit()"
          i18n="@@voice.audioNotice.ok"
        >
          Entendido
        </button>
      </div>
    </div>
  `,
})
export class AudioNotice {
  /**
   * Downloads the pack of the language and says whether it now recognises on the device; none where
   * the browser cannot download it.
   */
  readonly install = input<() => Promise<boolean>>();

  readonly accepted = output<void>();
  /** It recognises on this device now: the audio does not leave it. */
  readonly installed = output<void>();

  protected readonly installing = signal(false);
  protected readonly failed = signal(false);
  /** «Entendido» during the download closes the notice: what it ends in is no longer its business. */
  private destroyed = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.destroyed = true));
  }

  protected async installOnDevice(): Promise<void> {
    const install = this.install();
    // Disabled but reachable while it downloads, so the click still arrives
    if (!install || this.installing()) return;
    this.installing.set(true);
    const onDevice = await install();
    if (this.destroyed) return;
    this.installing.set(false);
    if (onDevice) this.installed.emit();
    else this.failed.set(true);
  }
}
