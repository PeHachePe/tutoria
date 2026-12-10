import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { manualMarkdown } from './markdown.mjs';
import { manualPage, parseManual, WEB_MANUALS } from './web.mjs';

const step = (title, extra = {}) => ({
  title,
  text: `Texto de ${title}`,
  image: 'x.png',
  ...extra,
});
const task = (id, title, extra = {}) => ({
  id,
  title,
  summary: `Resumen de ${title}`,
  unavailable: false,
  ...extra,
});

const INDEX = {
  firstSteps: ['create-block'],
  tasks: [
    task('find-exercise', 'Buscar un ejercicio'),
    task('create-block', 'Crear un bloque'),
    task('tour-live', 'Conocer En vivo'),
    task('talk', 'Hablar <con> el tutor', {
      summary: 'No disponible: Si tu navegador puede',
      unavailable: true,
    }),
  ],
  shared: [],
};
const RECORDS = {
  welcome: { steps: [step('¡Hola!'), step('La barra')] },
  'create-block': {
    steps: [
      step('Bloques', { action: 'Pulsa «Bloques»', image: 'create-block-01.png' }),
      step('Tus bloques', { text: 'Usa `npm` y **negrita**', image: 'create-block-02.png' }),
    ],
  },
  'find-exercise': { steps: [step('El buscador')] },
  'tour-live': { steps: [step('Grupo y bloque')] },
};

const markdown = (profile = 'teacher', index = INDEX) =>
  manualMarkdown({
    profile,
    index,
    records: RECORDS,
    date: '26/11/2026',
    image: (name) => `capturas/docente/${name.replace('.png', '.webp')}`,
  });

describe('parseManual', () => {
  const manual = parseManual(markdown());

  it('reads the title, the introduction, the edition and the note of the app', () => {
    assert.equal(manual.title, 'Manual del profesorado');
    assert.match(manual.intro, /^Cómo se usa TutorIA como docente/);
    assert.equal(manual.edition, 'Edición del 26/11/2026');
    assert.match(manual.notice, /botón «Ayuda»/);
  });

  it('keeps the welcome first and then each group in order, without the printed index', () => {
    assert.deepEqual(
      manual.groups.map((group) => group.title),
      [null, 'Primeros pasos', '¿Cómo se hace…?', 'Recorridos de pantalla'],
    );
    assert.equal(manual.groups[0].tasks[0].id, 'bienvenida');
    assert.equal(manual.groups[0].tasks[0].title, 'Bienvenida');
    assert.equal(manual.groups[0].tasks[0].steps.length, 2);
  });

  it('reads the tasks with their summary and steps', () => {
    const [block] = manual.groups[1].tasks;

    assert.equal(block.id, 'create-block');
    assert.equal(block.title, 'Crear un bloque');
    assert.equal(block.summary, 'Resumen de Crear un bloque');
    assert.deepEqual(
      block.steps.map((s) => s.title),
      ['Bloques', 'Tus bloques'],
    );
    assert.equal(block.steps[0].action, 'Pulsa «Bloques»');
    assert.equal(block.steps[0].actionLabel, 'Qué haces:');
    assert.equal(block.steps[0].image, 'capturas/docente/create-block-01.webp');
    assert.equal(block.steps[0].alt, 'Paso 1: Bloques');
    assert.equal(block.steps[1].action, undefined);
  });

  it('reads a task the app does not offer as unavailable, with its reason and no steps', () => {
    const talk = manual.groups[2].tasks.find((t) => t.id === 'talk');

    assert.equal(talk.unavailable, true);
    assert.equal(talk.steps.length, 0);
    assert.match(talk.summary, /^No disponible/);
    assert.match(talk.note, /La ayuda de la aplicación/);
  });

  it('reads the tasks shared with another manual, with their links', () => {
    const shared = parseManual(markdown('admin', { ...INDEX, shared: [INDEX.tasks[0]] })).groups.at(
      -1,
    );

    assert.equal(shared.id, 'tareas-compartidas');
    assert.match(shared.intro, /Manual del profesorado/);
    assert.deepEqual(shared.links, [
      { title: 'Buscar un ejercicio', file: 'docente', id: 'find-exercise' },
    ]);
  });

  it('refuses something that is not a manual', () => {
    assert.throws(() => parseManual('hola'), /manual/i);
  });
});

describe('manualPage', () => {
  const render = (overrides = {}) =>
    manualPage({
      markdown: markdown(),
      file: 'docente',
      date: '26/11/2026',
      size: () => ({ width: 880, height: 520 }),
      ...overrides,
    });

  it('is a page in Spanish with one h1, the tasks as h2 and the steps as h3', () => {
    const html = render();

    assert.match(html, /^<!doctype html>\n<html lang="es"/);
    assert.equal(html.match(/<h1[ >]/g).length, 1);
    assert.equal(html.match(/<h2[ >]/g).length, 5);
    assert.match(html, /<h3 id="create-block-1">/);
    assert.match(html, /<title>Manual del profesorado · TutorIA<\/title>/);
  });

  it('links each task from the side index, under the label of its group', () => {
    const html = render();

    assert.match(html, /<a href="#create-block"[^>]*>Crear un bloque<\/a>/);
    assert.match(html, /Primeros pasos/);
    assert.match(html, /<nav aria-label="Tareas de este manual">/);
  });

  it('shows each screenshot with its size, lazy, and a button to enlarge it', () => {
    const html = render();

    assert.match(
      html,
      /<img src="\.\.\/capturas\/docente\/create-block-01\.webp" alt="Paso 1: Bloques" width="880" height="520" loading="lazy">/,
    );
    assert.match(
      html,
      /<button type="button" class="zoom" aria-label="Ampliar la captura del paso 1: Bloques"/,
    );
  });

  it('marks the manual in view and links the other two and the PDF', () => {
    const html = render();

    assert.match(html, /<a href="\.\.\/docente\/" aria-current="page">/);
    assert.match(html, /<a href="\.\.\/alumno\/">/);
    assert.match(html, /<a href="\.\.\/administracion\/">/);
    assert.match(html, /href="\.\.\/docente\.pdf"/);
  });

  it('escapes the text and keeps inline marks', () => {
    const html = render();

    assert.match(html, /Hablar &lt;con&gt; el tutor/);
    assert.doesNotMatch(html, /<con>/);
    assert.match(html, /Usa <code>npm<\/code> y <strong>negrita<\/strong>/);
  });

  it('links the shared tasks to the page of the other manual', () => {
    const html = render({
      markdown: markdown('admin', { ...INDEX, shared: [INDEX.tasks[0]] }),
      file: 'administracion',
    });

    assert.match(html, /<a href="\.\.\/docente\/#find-exercise">Buscar un ejercicio<\/a>/);
  });

  it('gives a search box and a page without the date of the edition twice', () => {
    const html = render();

    assert.match(html, /<input[^>]*type="search"[^>]*id="search"/);
    assert.equal(html.match(/Edición del 26\/11\/2026/g).length, 1);
  });
});

describe('WEB_MANUALS', () => {
  it('lists the three manuals with their file, title, PDF and path in the site', () => {
    assert.deepEqual(
      WEB_MANUALS.map((manual) => manual.file),
      ['alumno', 'docente', 'administracion'],
    );
    assert.equal(WEB_MANUALS[0].href, 'manuales/alumno/');
    assert.equal(WEB_MANUALS[0].pdf, 'manuales/alumno.pdf');
    assert.equal(WEB_MANUALS[0].title, 'Manual del alumnado');
  });
});
