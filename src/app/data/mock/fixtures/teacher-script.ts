import type { ContentLocale } from '../../localized-text';

/**
 * What the scripted mascot of the teacher says (7.4o, D-174), in the three languages: the texts of
 * the simulated data, as `GENERAL_SCRIPTS` for the student's. Each `{…}` is filled with the data of
 * its query, where the students are already «Alumno 3», as the model sees them.
 */
export interface TeacherScript {
  /** What it can do, for anything else. */
  readonly answer: string;
  /** The groups of this school year: `{groups}`. */
  readonly groups: string;
  readonly noGroups: string;
  /** Who needs the teacher: the first ones, `{list}`, and how many more, `{more}`. */
  readonly stuck: string;
  readonly stuckMore: string;
  readonly nobodyStuck: string;
  /** One of the queue: «Alumno 3, 12 min en «Suma» (Tema 1): ha agotado las pistas». */
  readonly stuckLine: string;
  /** Why they need the teacher, by the kind of the reason of the live panel. */
  readonly reasons: Readonly<Record<string, string>>;
  /** How a group is doing, block by block: `{group}` and `{list}`. */
  readonly progress: string;
  /** «Tema 1: 60 % resuelto, 1,2 pistas por ejercicio». */
  readonly progressLine: string;
  /** Asked how «my group» is doing with several: which of `{groups}`, those of this school year. */
  readonly whichGroup: string;
  /** A student, group by group: `{student}` and `{list}`. */
  readonly summary: string;
  /** «1.º DAW A: 5 de 12 resueltos, 2 con pruebas que fallan». */
  readonly summaryLine: string;
  /** The tool did not find what it was asked for. */
  readonly notFound: string;
  /** Before the button of a page. */
  readonly open: string;
  /** Before the button of assigning, which opens the confirmation of Bloques. */
  readonly assign: string;
  /** Asked to assign elsewhere: it only can in Bloques, before the button that opens it. */
  readonly assignElsewhere: string;
}

export const TEACHER_SCRIPTS: Readonly<Record<ContentLocale, TeacherScript>> = {
  es: {
    answer:
      'Puedo decirte quién necesita ayuda ahora, cómo va un grupo bloque a bloque o cómo trabaja un alumno, y llevarte a la pantalla donde actuar. En Bloques, también asignar un ejercicio, siempre con tu confirmación.',
    groups: 'Este curso tienes estos grupos: {groups}.',
    noGroups: 'Este curso no tienes ningún grupo.',
    stuck: 'Necesitan ayuda: {list}.',
    stuckMore: ' Y {more} más en En vivo.',
    nobodyStuck: 'Ahora mismo nadie necesita ayuda en tus grupos. ¡Buena señal!',
    stuckLine: '{student}, {minutes} min en «{exercise}» ({block}): {reason}',
    reasons: {
      called: 'te ha llamado',
      hints_exhausted: 'ha agotado las pistas',
      stuck_failures: 'falla la misma prueba una y otra vez',
      chat_stuck: 'le dice al tutor que no puede seguir',
      unhelpful_answers: 'dice que las respuestas no le ayudan',
      hint_rush: 'pide pistas sin probarlas',
    },
    progress: 'Así va {group}: {list}.',
    progressLine: '{block}, {solved} % resuelto y {hints} pistas por ejercicio',
    whichGroup: '¿De qué grupo? Este curso tienes {groups}.',
    summary: 'Esto es lo que se ve de {student}: {list}.',
    summaryLine: '{group}, {solved} de {total} resueltos y {failing} con pruebas que fallan',
    notFound: 'No lo he encontrado. Prueba con otras palabras o con el nombre completo.',
    open: 'Te lo abro aquí:',
    assign: 'Te pido la confirmación en Bloques antes de cambiar nada:',
    assignElsewhere: 'Solo puedo asignar desde Bloques. Ábrelo y pídemelo allí:',
  },
  en: {
    answer:
      'I can tell you who needs help now, how a group is doing block by block or how a student works, and take you to the screen where you act. In Blocks, I can also assign an exercise, always after you confirm it.',
    groups: 'This school year you have these groups: {groups}.',
    noGroups: 'You have no group this school year.',
    stuck: 'They need help: {list}.',
    stuckMore: ' And {more} more in Live.',
    nobodyStuck: 'Nobody in your groups needs help right now. A good sign!',
    stuckLine: '{student}, {minutes} min on «{exercise}» ({block}): {reason}',
    reasons: {
      called: 'called you',
      hints_exhausted: 'used up the hints',
      stuck_failures: 'fails the same test run after run',
      chat_stuck: 'tells the tutor they cannot go on',
      unhelpful_answers: 'says the answers do not help',
      hint_rush: 'asks for hints without trying them',
    },
    progress: 'This is how {group} is doing: {list}.',
    progressLine: '{block}, {solved} % solved and {hints} hints per exercise',
    whichGroup: 'Which group? This school year you have {groups}.',
    summary: 'This is what shows of {student}: {list}.',
    summaryLine: '{group}, {solved} of {total} solved and {failing} with failing tests',
    notFound: 'I could not find it. Try other words or the full name.',
    open: 'Here you are:',
    assign: 'I ask you to confirm it in Blocks before anything changes:',
    assignElsewhere: 'I can only assign from Blocks. Open it and ask me there:',
  },
  ca: {
    answer:
      'Et puc dir qui necessita ajuda ara, com va un grup bloc a bloc o com treballa un alumne, i portar-te a la pantalla on actuar. A Blocs, també assignar un exercici, sempre amb la teva confirmació.',
    groups: 'Aquest curs tens aquests grups: {groups}.',
    noGroups: 'Aquest curs no tens cap grup.',
    stuck: 'Necessiten ajuda: {list}.',
    stuckMore: ' I {more} més a En directe.',
    nobodyStuck: 'Ara mateix ningú no necessita ajuda als teus grups. Bon senyal!',
    stuckLine: '{student}, {minutes} min a «{exercise}» ({block}): {reason}',
    reasons: {
      called: "t'ha cridat",
      hints_exhausted: 'ha esgotat les pistes',
      stuck_failures: 'falla la mateixa prova una vegada i una altra',
      chat_stuck: 'diu al tutor que no pot continuar',
      unhelpful_answers: 'diu que les respostes no li ajuden',
      hint_rush: 'demana pistes sense provar-les',
    },
    progress: 'Així va {group}: {list}.',
    progressLine: '{block}, {solved} % resolt i {hints} pistes per exercici',
    whichGroup: 'De quin grup? Aquest curs tens {groups}.',
    summary: 'Això és el que es veu de {student}: {list}.',
    summaryLine: '{group}, {solved} de {total} resolts i {failing} amb proves que fallen',
    notFound: "No l'he trobat. Prova amb altres paraules o amb el nom complet.",
    open: "Te l'obro aquí:",
    assign: 'Et demano la confirmació a Blocs abans de canviar res:',
    assignElsewhere: 'Només puc assignar des de Blocs. Obre-ho i demana-m’ho allà:',
  },
};
