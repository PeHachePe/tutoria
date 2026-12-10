import { Component, inject } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatDivider } from '@angular/material/divider';
import { MatIcon } from '@angular/material/icon';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatTooltip } from '@angular/material/tooltip';

import type { RingStyle } from '../../../core/speech/call-sounds';
import type { SpeechRate } from '../../../core/speech/speech-service';
import { SettingsStore } from '../../settings/settings-store';
import { StudentVoice } from '../../settings/student-voice';
import { UNSUPPORTED_REASONS } from '../../settings/unsupported-reason';
import { RATE_CHOICES, RING_CHOICES } from '../../settings/voice-choices';
import { VoiceCall } from '../voice-call';

/** Each menu its own ids, for the hints its items point at. */
let nextId = 0;

/**
 * «Ajustes de la llamada» (7.4n7b): the speed, the ring and the two ways to interrupt the tutor,
 * from the card of the call and kept as in Ajustes › Voz. A choice does not close the menu, so
 * several are made in one go, and closing it gives the focus back to its button. What the browser
 * cannot do is struck through and disabled, with the reason in place of the hint (D-163). A ring
 * chosen here does not sound: the microphone of the call would hear it.
 */
@Component({
  selector: 'app-call-settings-menu',
  imports: [MatDivider, MatIcon, MatIconButton, MatMenu, MatMenuItem, MatMenuTrigger, MatTooltip],
  template: `
    <button
      matIconButton
      type="button"
      [attr.aria-label]="label"
      [matTooltip]="label"
      [matMenuTriggerFor]="menu"
    >
      <mat-icon>tune</mat-icon>
    </button>
    <mat-menu #menu="matMenu" xPosition="before" yPosition="above" class="call-settings-menu">
      <div role="group" [attr.aria-labelledby]="id + '-rate-heading'">
        <p
          [id]="id + '-rate-heading'"
          class="px-3 pt-2 pb-1 text-label-medium text-on-surface-variant"
          i18n="@@settings.voice.rate"
        >
          Velocidad
        </p>
        @for (choice of rateChoices; track choice.rate) {
          <button
            mat-menu-item
            type="button"
            role="menuitemradio"
            [attr.aria-checked]="settings.speechRate() === choice.rate"
            (click)="$event.stopPropagation(); chooseRate(choice.rate)"
          >
            <span class="flex w-full items-center justify-between gap-4">
              {{ choice.label }}
              @if (settings.speechRate() === choice.rate) {
                <mat-icon>check</mat-icon>
              }
            </span>
          </button>
        }
      </div>
      <mat-divider />
      <div role="group" [attr.aria-labelledby]="id + '-ring-heading'">
        <p
          [id]="id + '-ring-heading'"
          class="px-3 pt-2 pb-1 text-label-medium text-on-surface-variant"
          i18n="@@settings.voice.ring"
        >
          Tono de llamada
        </p>
        @for (choice of ringChoices; track choice.style) {
          <button
            mat-menu-item
            type="button"
            role="menuitemradio"
            disabledInteractive
            [disabled]="unsupported()"
            [attr.aria-checked]="settings.ringStyle() === choice.style"
            [attr.aria-describedby]="unsupported() ? id + '-ring' : null"
            (click)="$event.stopPropagation(); chooseRing(choice.style)"
          >
            <span class="flex w-full items-center justify-between gap-4">
              <span [class.line-through]="unsupported()">{{ choice.label }}</span>
              @if (settings.ringStyle() === choice.style) {
                <mat-icon>check</mat-icon>
              }
            </span>
          </button>
        }
        @if (unsupported()) {
          <p [id]="id + '-ring'" class="px-3 pt-2 pb-1 text-label-medium text-on-surface-variant">
            {{ noRecognition }}
          </p>
        }
      </div>
      <mat-divider />
      <button
        mat-menu-item
        type="button"
        role="menuitemcheckbox"
        disabledInteractive
        [disabled]="unsupported()"
        [attr.aria-checked]="settings.interruptBySpeaking()"
        [attr.aria-labelledby]="id + '-speaking-label'"
        [attr.aria-describedby]="id + '-speaking'"
        (click)="$event.stopPropagation(); toggleSpeaking()"
      >
        <mat-icon>{{ settings.interruptBySpeaking() ? 'toggle_on' : 'toggle_off' }}</mat-icon>
        <span class="flex flex-col py-2">
          <span
            [id]="id + '-speaking-label'"
            [class.line-through]="unsupported()"
            i18n="@@settings.voice.interruptBySpeaking"
            >Interrumpir al tutor hablando</span
          >
          <span [id]="id + '-speaking'" class="text-body-small">
            @if (unsupported()) {
              {{ noRecognition }}
            } @else {
              <ng-container i18n="@@call.settings.interruptBySpeaking.hint"
                >En Chrome y Edge, también con altavoces. En otros navegadores, mejor con
                auriculares.</ng-container
              >
            }
          </span>
        </span>
      </button>
      <button
        mat-menu-item
        type="button"
        role="menuitemcheckbox"
        disabledInteractive
        [disabled]="unsupported()"
        [attr.aria-checked]="settings.controlInterrupts()"
        [attr.aria-labelledby]="id + '-control-label'"
        [attr.aria-describedby]="id + '-control'"
        (click)="$event.stopPropagation(); toggleControl()"
      >
        <mat-icon>{{ settings.controlInterrupts() ? 'toggle_on' : 'toggle_off' }}</mat-icon>
        <span class="flex flex-col py-2">
          <span
            [id]="id + '-control-label'"
            [class.line-through]="unsupported()"
            i18n="@@settings.voice.controlInterrupts"
            >Interrumpir al tutor con la tecla Control</span
          >
          <span [id]="id + '-control'" class="text-body-small">
            @if (unsupported()) {
              {{ noRecognition }}
            } @else {
              <ng-container i18n="@@call.settings.controlInterrupts.hint"
                >Pulsar y soltar Control lo calla.</ng-container
              >
            }
          </span>
        </span>
      </button>
    </mat-menu>
  `,
})
export class CallSettingsMenu {
  protected readonly settings = inject(SettingsStore);
  private readonly voice = inject(StudentVoice);
  /** The call, to change at once whether it listens over the tutor; none in the showcase. */
  private readonly call = inject(VoiceCall, { optional: true });

  protected readonly id = `call-settings-${nextId++}`;
  protected readonly label = $localize`:@@call.settings:Ajustes de la llamada`;
  protected readonly rateChoices = RATE_CHOICES;
  protected readonly ringChoices = RING_CHOICES;
  /** The same condition as in Ajustes › Voz (D-163): a browser that cannot recognise the voice. */
  protected readonly unsupported = this.voice.recognitionUnsupported;
  protected readonly noRecognition = UNSUPPORTED_REASONS['no-recognition'];

  /** From the next sentence the tutor says: each one takes the speed when it starts. */
  protected chooseRate(rate: SpeechRate): void {
    this.settings.setSpeechRate(rate);
  }

  /** Disabled but reachable where it cannot call, so the click still arrives (D-087). */
  protected chooseRing(style: RingStyle): void {
    if (!this.unsupported()) this.settings.setRingStyle(style);
  }

  protected toggleSpeaking(): void {
    if (this.unsupported()) return;
    const on = !this.settings.interruptBySpeaking();
    if (this.call) this.call.setInterruptBySpeaking(on);
    else this.settings.setInterruptBySpeaking(on);
  }

  protected toggleControl(): void {
    if (!this.unsupported()) this.settings.setControlInterrupts(!this.settings.controlInterrupts());
  }
}
