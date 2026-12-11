import type { Page } from '@playwright/test';

import { switchUser, USERS } from '../support/session';
import { ASSIGNMENTS, exercisePath, runButton, writeCode } from '../support/workspace';

/** A finished screen for `npm run screenshots` (5.6): the code of its ficha, its URL and its user. */
export interface Screen {
  /** Code of its ficha in docs/screens, such as `02-catalogo`. */
  readonly code: string;
  readonly path: string;
  /** Role of the seed user that sees it (support/session.ts), or null for a screen without a session. */
  readonly user: keyof typeof USERS | null;
  /** What to do on the screen before capturing it, such as running the tests. */
  readonly prepare?: (page: Page) => Promise<void>;
}

/** The sum of a vector, writing each partial sum, so every test of the results has its console. */
const CODE_WITH_CONSOLE = [
  'function sum(numbers) {',
  '  let total = 0;',
  '  for (const number of numbers) {',
  '    total += number;',
  "    console.log('suma parcial', total);",
  '  }',
  '  return total;',
  '}',
  '',
].join('\n');

/**
 * Writes the code above and runs the tests. On the phone the editor is in the «Código» tab; on the
 * other sizes the code is enlarged, so the results have room to show the console.
 */
async function runWithConsole(page: Page): Promise<void> {
  const tab = page.getByRole('tab', { name: /^Código/ });
  if (await tab.isVisible()) await tab.click();
  await writeCode(page, CODE_WITH_CONSOLE);
  await runButton(page).click();
  await page.getByText('Todas superadas').waitFor();
  const enlarge = page.getByRole('button', { name: 'Ampliar el código' });
  if (await enlarge.isVisible()) await enlarge.click();
  // Out of the button, so its tooltip does not stay in the capture
  await page.mouse.move(0, 0);
}

/**
 * Opens the mascot of the catalog (7.4k1) and, the first time, asks what is left to do from its
 * suggestions: the next sizes find the conversation already there.
 */
async function askTheMascot(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Abrir el tutor', exact: true }).click();
  const tutor = page.getByRole('region', { name: 'Tutor' });
  const suggestion = tutor.getByRole('button', { name: '¿Qué me queda por hacer?' });
  if (await suggestion.isVisible()) await suggestion.click();
  await tutor
    .getByRole('group', { name: 'Conversación con el tutor' })
    .getByText(/Has superado \d+ de \d+ ejercicios/)
    .waitFor();
  // Out of the mascot, so its tooltip does not stay in the capture
  await page.mouse.move(0, 0);
}

/** 1.º DAW A in basic programming, where Lucía works. */
const DAW_BASIC_GROUP = '20000000-0000-4000-8000-000000000001';

/**
 * Lucía calls the teacher from an exercise she is working on, and the teacher opens the live panel
 * of her group (7.4h3): the call goes first in «A quién atender», in class.
 */
async function callTheTeacher(page: Page): Promise<void> {
  await switchUser(page, USERS.student);
  await page.goto(exercisePath(ASSIGNMENTS.passed));
  // On the phone the code is in the «Código» tab, which shows once the page has loaded
  const tab = page.getByRole('tab', { name: /^Código/ });
  const call = page.getByRole('button', { name: 'Llamar al profesor' });
  // Each size captures again: from the second on, the call of the first is still waiting
  const waiting = page.getByRole('button', { name: 'Ya no hace falta' });
  await tab.or(call).or(waiting).first().waitFor();
  if (await tab.isVisible()) await tab.click();
  await call.or(waiting).first().waitFor();
  if (await call.isVisible()) {
    await call.click();
    await page.getByRole('menuitem', { name: 'No entiendo el enunciado' }).click();
    await waiting.waitFor();
  }
  await switchUser(page, USERS.teacher);
  await page.goto(`/docente/en-vivo?grupo=${DAW_BASIC_GROUP}`);
  await page.getByText('Te ha llamado: no entiende el enunciado').waitFor();
}

/**
 * Where the mascot keeps a conversation in the tab, by area and user (`SESSION_CONVERSATION_KEY` of
 * src/app/mascot/session-conversation.ts, which the e2e do not import: it is an Angular service).
 */
const MASCOT_SESSION_KEY = 'tutoria.mascot-session';

/**
 * After Lucía's call, Marta asks her mascot who needs help (7.4o): the answer names Lucía, whose name
 * the model never saw (D-174), with the button to her page.
 */
async function askTheTeacherMascot(page: Page): Promise<void> {
  // Each size captures again, always with a new conversation: changing the user of the demo does not
  // sign out, so the one of the size before would still be in the tab
  await page.evaluate((prefix) => {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith(`${prefix}.`)) sessionStorage.removeItem(key);
    }
  }, MASCOT_SESSION_KEY);
  await callTheTeacher(page);
  await page.getByRole('button', { name: 'Abrir el tutor', exact: true }).click();
  const tutor = page.getByRole('region', { name: 'Tutor' });
  await tutor.getByRole('button', { name: '¿Quién necesita ayuda ahora?' }).click();
  // The answer is written out word by word: its buttons come at the end
  await tutor.getByRole('button', { name: /Abrir la ficha de / }).waitFor();
  // Out of the mascot, so its tooltip does not stay in the capture
  await page.mouse.move(0, 0);
}

/**
 * Screens with their step closed. Each screen step adds its entry when it closes, so the
 * screenshots of a delivery only show finished screens.
 */
export const SCREENS: readonly Screen[] = [
  { code: '01-acceso', path: '/login', user: null },
  // The screen of the first sign-in (7.4i3), out of every area: in the ficha of the login
  { code: '01b-contrasena', path: '/contrasena-nueva', user: 'firstSignIn' },
  { code: '02-catalogo', path: '/alumno', user: 'studentHalfway' },
  // Exercise 3 (Suma de los elementos de un vector), the model of the statements (2.5), by its
  // assignment in 1.º DAW A: the workspace opens assignments since 2.5c
  {
    code: '03-trabajo',
    path: '/alumno/ejercicio/60000000-0000-4000-8000-000000000003',
    user: 'studentHalfway',
  },
  // The results of a run, with what the code writes to the console (7.4h1): Lucía, in the exercise
  // she has not started in the resit of the second block
  {
    code: '03b-resultados',
    path: exercisePath(ASSIGNMENTS.notStarted),
    user: 'student',
    prepare: runWithConsole,
  },
  { code: '05-ajustes', path: '/alumno/ajustes', user: 'studentHalfway' },
  { code: '05b-datos', path: '/alumno/datos', user: 'studentHalfway' },
  // The mascot of the area, open over the catalog with a question answered (7.4k1)
  { code: '15-mascota', path: '/alumno', user: 'studentHalfway', prepare: askTheMascot },
  // In class, with a call to the teacher first in the queue (7.4h3)
  { code: '06-en-vivo', path: '/docente/en-vivo', user: 'teacher', prepare: callTheTeacher },
  // An attempt of the seed with failed runs, hints answered by the tutor and the submission
  {
    code: '07-detalle',
    path: '/docente/en-vivo/70000000-0000-4000-8000-000000000011',
    user: 'teacher',
  },
  { code: '08-ejercicios', path: '/docente/ejercicios', user: 'teacher' },
  // The form of exercise 3 (Suma de los elementos de un vector), started by the students (4.3)
  {
    code: '08b-ejercicio',
    path: '/docente/ejercicios/40000000-0000-4000-8000-000000000003',
    user: 'teacher',
  },
  // The blocks of 1.º DAW A in basic programming, with due dates and a hidden block (4.3b)
  {
    code: '08c-bloques',
    path: '/docente/bloques?grupo=20000000-0000-4000-8000-000000000001',
    user: 'teacher',
  },
  // The same group a year before, closed: its blocks read only, with the notice (5.2f)
  {
    code: '08c-bloques-cerrado',
    path: '/docente/bloques?grupo=20000000-0000-4000-8000-000000000177',
    user: 'teacher',
  },
  // The history of 1.º DAW A in basic programming: five blocks, the resit in grey, due dates and
  // the students block by block (4.4, 7.4d)
  {
    code: '09-historico',
    path: '/docente/historico?grupo=20000000-0000-4000-8000-000000000001',
    user: 'teacher',
  },
  // The page of Hugo in 1.º DAW A, basic programming: his progress, his hints block by block, what
  // stands out (stuck once, the top hint) and every exercise down to its attempt (7.4j)
  {
    code: '14-ficha-alumno',
    path: '/docente/alumnos/10000000-0000-4000-8000-000000000012?grupo=20000000-0000-4000-8000-000000000001',
    user: 'teacher',
  },
  // The mascot of the teacher, open over En vivo with who needs help (7.4o1)
  {
    code: '18-mascota-docente',
    path: '/docente/en-vivo',
    user: 'teacher',
    prepare: askTheTeacherMascot,
  },
  // The accounts of the seed, by name: the administration first, with «Tú» (5.1b)
  { code: '10-usuarios', path: '/admin/usuarios', user: 'admin' },
  // The groups of Marta, with 1.º DAW A in basic programming open and its students (5.2b)
  {
    code: '11-grupos',
    path: '/docente/grupos?grupo=20000000-0000-4000-8000-000000000001',
    user: 'teacher',
  },
  // 1.º DAW A a year before, closed: its final evaluation still to do, at sight (5.2g)
  {
    code: '11-grupos-evaluacion',
    path: '/docente/grupos?clase=c0000000-0000-4000-8000-000000000118',
    user: 'teacher',
  },
  // The AI provider of the seed, Gemini with three fallbacks (7.4f); the subjects have their own page (7.4k5)
  { code: '12-sistema', path: '/admin/sistema', user: 'admin' },
  // The reports of the tutor: none in the simulated data until a student sends one (7.4k5)
  { code: '16-informes', path: '/admin/informes', user: 'admin' },
  // The 21 subjects of the seed, ten a page, by name (7.4k5)
  { code: '17-asignaturas', path: '/admin/asignaturas', user: 'admin' },
];
