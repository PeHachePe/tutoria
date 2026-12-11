import { Component, computed, inject } from '@angular/core';
import { MatAnchor } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

import { AuthStore } from '../../auth/auth-store';
import { APP_PATHS } from '../../core/app-paths';
import type { RecognitionPlace } from '../../core/speech/speech-service';
import { StudentVoice } from '../settings/student-voice';
import { DataDeletionRequest } from './data-deletion-request';
import { GUIDE_ANCHORS, GuideAnchor } from '../../core/guide/guide-anchor';

/** An item of the lists of the page: an icon, what it is and a line of detail. */
interface DataItem {
  readonly icon: string;
  readonly title: string;
  readonly detail: string;
}

/** What the app records while the student works (2.8): each item, in plain words. */
const RECORDED: readonly DataItem[] = [
  {
    icon: 'schedule',
    title: $localize`:@@myData.recorded.time:Cuándo trabajas en cada ejercicio`,
    detail: $localize`:@@myData.recorded.time.detail:Cuándo empiezas, guardas, ejecutas las pruebas y entregas.`,
  },
  {
    icon: 'code',
    title: $localize`:@@myData.recorded.code:Tu código`,
    detail: $localize`:@@myData.recorded.code.detail:Se guarda automáticamente mientras escribes, para que no lo pierdas y tu docente pueda verlo.`,
  },
  {
    icon: 'checklist',
    title: $localize`:@@myData.recorded.runs:Las ejecuciones de las pruebas`,
    detail: $localize`:@@myData.recorded.runs.detail:Cuántas pruebas pasan y cuáles fallan.`,
  },
  {
    icon: 'lightbulb',
    title: $localize`:@@myData.recorded.hints:Las pistas que pides`,
    detail: $localize`:@@myData.recorded.hints.detail:Cuántas y de qué nivel.`,
  },
  {
    icon: 'chat',
    title: $localize`:@@myData.recorded.chat:La conversación con el tutor`,
    detail: $localize`:@@myData.recorded.chat.detail:El texto de lo que le preguntas y de lo que te responde, también si le pides la solución, y si la pregunta la escribiste, la dictaste, la hiciste en la llamada o con un atajo.`,
  },
  {
    // «¿Te ha ayudado?» (7.4i4, D-152): the student has to know where the thumb goes
    icon: 'thumb_up',
    title: $localize`:@@myData.recorded.rating:Si una respuesta del tutor te ha ayudado`,
    detail: $localize`:@@myData.recorded.rating.detail:El pulgar que le das a cada respuesta, para que tu docente sepa qué ayuda de verdad. Puedes cambiarlo o quitarlo cuando quieras.`,
  },
  {
    // The general conversation of the mascot (7.4k2, D-138): only its student reads it
    icon: 'pets',
    title: $localize`:@@myData.recorded.mascot:La conversación con la mascota fuera de los ejercicios`,
    detail: $localize`:@@myData.recorded.mascot.detail:Lo que le preguntas y lo que te responde. Solo la ves tú: tu docente no la ve. En Ajustes › Mascota puedes borrarla entera o dejar de guardarla.`,
  },
  {
    icon: 'content_paste',
    title: $localize`:@@myData.recorded.paste:Cuándo pegas código`,
    detail: $localize`:@@myData.recorded.paste.detail:Cuándo pegas o arrastras texto al editor y cuánto.`,
  },
  {
    icon: 'tab',
    title: $localize`:@@myData.recorded.away:Cuándo sales de la pantalla de trabajo`,
    detail: $localize`:@@myData.recorded.away.detail:Cuándo cambias de pestaña o de ventana y cuánto tiempo estás fuera, pero no adónde vas.`,
  },
  {
    // The guided help (2.12): only its owner reads it, unlike everything above
    icon: 'help',
    title: $localize`:@@myData.recorded.guide:Qué ayuda has visto`,
    detail: $localize`:@@myData.recorded.guide.detail:Solo para no repetírtela. Tu docente no lo ve.`,
  },
];

/**
 * The model of the tutor, the first external service that takes part; also of the teacher's mascot,
 * which sends the progress of the students under an alias (7.4o, D-174).
 */
const AI_SERVICE: DataItem = {
  icon: 'smart_toy',
  title: $localize`:@@myData.services.ai.title:El modelo de IA del tutor`,
  detail: $localize`:@@myData.services.ai:Las respuestas del tutor las redacta un modelo de inteligencia artificial de un proveedor externo. Recibe el enunciado, tu código, la conversación y el nivel de pista, pero no tu nombre ni tu correo. Si tu docente pregunta a su mascota por sus grupos, también recibe tu progreso, con un seudónimo en lugar de tu nombre.`,
};

/**
 * What the speech recognition receives, by where this browser transcribes (2.11); without knowing
 * it (the voice off), what any browser may do. Downloadable still goes to the service until then.
 */
const VOICE_ON_SERVER = $localize`:@@myData.services.voice.server:Con la voz activada, este navegador envía el audio a su servicio de reconocimiento para transcribirlo. TutorIA no lo graba. Si prefieres evitarlo, puedes escribir siempre.`;
const VOICE_DETAILS: Readonly<Record<RecognitionPlace | 'unknown', string>> = {
  unknown: $localize`:@@myData.services.voice:Cuando uses la voz, el reconocimiento lo hace tu navegador, que puede enviar el audio a un servicio externo para transcribirlo (Chrome, a Google). Si prefieres evitarlo, puedes escribir siempre.`,
  device: $localize`:@@myData.services.voice.device:Con la voz activada, este navegador la transcribe en tu equipo: el audio no sale de él.`,
  server: VOICE_ON_SERVER,
  downloadable: VOICE_ON_SERVER,
  none: $localize`:@@myData.services.voice.none:Este navegador no reconoce la voz: al tutor se le escribe.`,
};

const VOICE_TITLE = $localize`:@@myData.services.voice.title:El reconocimiento de voz`;

/**
 * What the app records, what it never records, what for and who sees it (/alumno/datos, ficha 05b,
 * RF-07), as in the prototype (figure 23). Reading it also counts as seeing the first-time notice.
 */
/**
 * The rights of the student over their data (7.4e, GDPR arts. 15-21), in the short version: what
 * each one is and whom to ask. The school is the controller, so it is who attends them.
 */
const RIGHTS: readonly DataItem[] = [
  {
    icon: 'visibility',
    title: $localize`:@@myData.rights.access:Acceder a ellos`,
    detail: $localize`:@@myData.rights.access.detail:Aquí ves qué se registra; si quieres una copia, pídesela a tu centro.`,
  },
  {
    icon: 'edit',
    title: $localize`:@@myData.rights.rectify:Corregirlos`,
    detail: $localize`:@@myData.rights.rectify.detail:Si tu nombre o tu correo no son correctos, díselo a tu docente o a tu centro.`,
  },
  {
    icon: 'delete',
    title: $localize`:@@myData.rights.erase:Que se borren`,
    detail: $localize`:@@myData.rights.erase.detail:Con «Solicitar la baja de mis datos», la administración de TutorIA da de baja tu cuenta.`,
  },
  {
    icon: 'block',
    title: $localize`:@@myData.rights.object:Oponerte a su uso`,
    detail: $localize`:@@myData.rights.object.detail:Escribe al delegado de protección de datos de tu centro.`,
  },
];

@Component({
  selector: 'app-registered-data-page',
  imports: [DataDeletionRequest, GuideAnchor, MatAnchor, MatIcon, RouterLink],
  templateUrl: './registered-data-page.html',
})
export class RegisteredDataPage {
  protected readonly anchors = GUIDE_ANCHORS;
  protected readonly recorded = RECORDED;
  protected readonly rights = RIGHTS;
  private readonly recognition = inject(StudentVoice).recognition;
  /** The external services that take part, and what each one receives. */
  protected readonly services = computed((): readonly DataItem[] => [
    AI_SERVICE,
    {
      icon: 'mic',
      title: VOICE_TITLE,
      detail: VOICE_DETAILS[this.recognition() ?? 'unknown'],
    },
  ]);
  protected readonly catalogPath = APP_PATHS.student.catalog;
  protected readonly settingsPath = APP_PATHS.student.settings;

  constructor() {
    void inject(AuthStore).markPrivacyNoticeSeen();
  }
}
