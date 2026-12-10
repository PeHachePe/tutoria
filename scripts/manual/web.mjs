// The web version of the user manuals (step 7.4h4d): one static page per profile, made from the
// Markdown of docs/manual (the same text as the PDF) with a side index of tasks, a search box and
// screenshots that open larger. It lives in dist/diary/manuales/<file>/index.html.
import { escapeHtml } from '../diary/markdown.mjs';
import { MANUALS } from './content.mjs';

/** Where the manuals are in the published site (manuales/), for the pages that link them (the cover). */
export const WEB_MANUALS = Object.values(MANUALS).map(({ file, title, intro }) => ({
  file,
  title,
  intro,
  href: `manuales/${file}/`,
  pdf: `manuales/${file}.pdf`,
}));

/** The screenshots are cut to at least this size (7.0c) when their real one is not known. */
const DEFAULT_SIZE = { width: 880, height: 520 };
const WELCOME_ID = 'bienvenida';
const INDEX_TITLE = 'Índice';

const ANCHOR = /<a id="([^"]+)"><\/a>/;
const stripAnchor = (text) => text.replace(ANCHOR, '').trim();
const anchorOf = (text) => ANCHOR.exec(text)?.[1];

/**
 * What the Markdown of a manual says: its title, introduction, edition and note, and its groups of
 * tasks (the welcome first, without a title), each task with its summary and steps. A group of
 * shared tasks has links instead of tasks.
 */
export function parseManual(markdown) {
  const manual = { title: '', intro: '', edition: '', notice: '', groups: [] };
  let section = null; // The part of the page being read: the title, a group or the printed index
  let group = null;
  let task = null;
  let step = null;

  for (const { level, text, body } of blocks(markdown)) {
    if (level === 1) {
      manual.title = text;
      const [intro = '', edition = '', notice = ''] = paragraphs(body);
      Object.assign(manual, { intro, edition: edition.replace(/^_|\.?_$/g, ''), notice });
      section = 'title';
    } else if (level === 2) {
      task = step = null;
      if (stripAnchor(text) === INDEX_TITLE) {
        section = 'index';
        continue;
      }
      const id = anchorOf(text);
      const title = stripAnchor(text);
      section = 'group';
      if (id === WELCOME_ID) {
        group = { title: null, tasks: [] };
        task = { id, title, summary: paragraphs(body).join(' '), steps: [] };
        group.tasks.push(task);
      } else if (id) {
        group = { id, title, intro: paragraphs(body)[0] ?? '', links: linksOf(body), tasks: [] };
      } else {
        group = { title, tasks: [] };
      }
      manual.groups.push(group);
    } else if (section === 'group' && level === 3 && anchorOf(text)) {
      const [summary = '', ...rest] = paragraphs(body);
      const parts = /^_(.*)_(.*)$/.exec(summary);
      task = { id: anchorOf(text), title: stripAnchor(text), steps: [] };
      Object.assign(task, parts ? { summary: parts[1], note: parts[2].trim() } : { summary });
      task.unavailable = Boolean(task.note);
      if (rest.length) task.summary += ` ${rest.join(' ')}`;
      group.tasks.push(task);
      step = null;
    } else if (section === 'group' && task && /^\d+\. /.test(text)) {
      step = stepOf(text, body);
      task.steps.push(step);
    }
  }
  if (!manual.title || manual.groups.length === 0) {
    throw new Error('El texto no es un manual: falta su título o sus tareas.');
  }
  return manual;
}

/** The headings of the Markdown (levels 1 to 4) with the lines under each one. */
function blocks(markdown) {
  const result = [];
  let current = { level: 0, text: '', body: [] };
  for (const line of markdown.split('\n')) {
    const heading = /^(#{1,4}) (.*)$/.exec(line);
    if (heading) {
      result.push(current);
      current = { level: heading[1].length, text: heading[2].trim(), body: [] };
    } else {
      current.body.push(line);
    }
  }
  result.push(current);
  return result.filter((block) => block.level > 0);
}

/** The paragraphs of some lines, without comments, lists or images. */
function paragraphs(lines) {
  return lines
    .join('\n')
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter((paragraph) => paragraph && !/^(<!--|- |!\[)/.test(paragraph));
}

function linksOf(lines) {
  return lines
    .map((line) => /^- \[([^\]]+)\]\(([^.)]+)\.md#([^)]+)\)$/.exec(line.trim()))
    .filter(Boolean)
    .map(([, title, file, id]) => ({ title, file, id }));
}

function stepOf(heading, lines) {
  const step = { title: heading.replace(/^\d+\. /, ''), text: '' };
  const texts = [];
  for (const paragraph of paragraphs(lines.concat(['']))) texts.push(paragraph);
  for (const line of lines) {
    const image = /^!\[(.*)\]\((.*)\)$/.exec(line.trim());
    if (image) Object.assign(step, { alt: image[1], image: image[2] });
  }
  for (const paragraph of texts) {
    const action = /^\*\*([^*]+)\*\* (.*)$/.exec(paragraph);
    if (action) Object.assign(step, { actionLabel: action[1], action: action[2] });
    else step.text = step.text ? `${step.text} ${paragraph}` : paragraph;
  }
  return step;
}

/** Inline Markdown: code, bold, italics and links (those to another manual go to its page). */
function inline(text) {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])_([^_]+)_(?=[\s).,;:]|$)/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, target) => {
      const other = /^([a-z]+)\.md(#.*)?$/.exec(target);
      return `<a href="${other ? `../${other[1]}/${other[2] ?? ''}` : target}">${label}</a>`;
    });
}

/**
 * The page of a manual. `markdown` is the text of docs/manual/<file>.md; `size` gives the width and
 * height of a screenshot by its path in that text, so the page does not jump while they load.
 */
export function manualPage({ markdown, file, size = () => DEFAULT_SIZE }) {
  const manual = parseManual(markdown);
  const profile = WEB_MANUALS.find((entry) => entry.file === file);
  const tasks = manual.groups.flatMap((group) => group.tasks);

  const tabs = WEB_MANUALS.map(
    (entry) =>
      `<a href="../${entry.file}/"${entry.file === file ? ' aria-current="page"' : ''}>${escapeHtml(tabLabel(entry.title))}</a>`,
  ).join('');
  const sideIndex = manual.groups
    .map((group) => {
      const items = group.links
        ? `<li><a href="#${group.id}">${escapeHtml(group.title)}</a></li>`
        : group.tasks.map((t) => `<li><a href="#${t.id}">${escapeHtml(t.title)}</a></li>`).join('');
      const label =
        group.title && !group.links ? `<p class="group">${escapeHtml(group.title)}</p>` : '';
      return `${label}<ul>${items}</ul>`;
    })
    .join('');
  const sections = manual.groups
    .map((group) =>
      group.links
        ? sharedSection(group)
        : group.tasks.map((t) => taskSection(t, group, size)).join(''),
    )
    .join('');

  return `<!doctype html>
<html lang="es" data-theme="dark">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(manual.title)} · TutorIA</title>
    <meta name="robots" content="noindex">
    <link rel="icon" href="../../favicon.svg">
    <link rel="stylesheet" href="../../common.css">
    <link rel="stylesheet" href="../manual.css">
    <script src="../theme.js"></script>
  </head>
  <body class="manual">
    <a class="skip" href="#main">Saltar al contenido</a>
    <header class="mtop">
      <a class="brand" href="../../index.html"><img src="../../favicon.svg" alt="" width="32" height="32"><span><b>TutorIA</b> · manuales</span></a>
      <nav class="tabs" aria-label="Manuales">${tabs}</nav>
      <a class="btn" href="../${file}.pdf" download>PDF</a>
      <button type="button" class="btn icon" data-theme-toggle aria-label="Cambiar entre tema claro y oscuro"><span aria-hidden="true">◐</span></button>
      <button type="button" class="btn menu" id="menu" aria-expanded="false" aria-controls="side">Índice</button>
    </header>
    <div class="layout" style="--c: var(--${profile ? `p${WEB_COLORS[file]}` : 'p3'}); --t: var(--t${WEB_COLORS[file] ?? 3})">
      <aside class="side" id="side">
        <label class="sr-only" for="search">Buscar en el manual</label>
        <input type="search" id="search" placeholder="Buscar en el manual…" autocomplete="off">
        <p class="count" id="count" role="status"></p>
        <nav aria-label="Tareas de este manual">${sideIndex}</nav>
      </aside>
      <main id="main">
        <h1>${escapeHtml(manual.title)}</h1>
        <p class="lead">${inline(manual.intro)}</p>
        <p class="edition">${escapeHtml(manual.edition)}</p>
        <p class="notice">${inline(manual.notice)}</p>
        <p class="empty" id="empty" hidden>Ninguna tarea contiene lo que buscas.</p>
        ${sections}
      </main>
    </div>
    <dialog id="zoom" aria-label="Captura ampliada">
      <form method="dialog"><button class="btn" aria-label="Cerrar la captura">Cerrar</button></form>
      <img src="" alt="">
    </dialog>
    <script src="../manual.js"></script>
  </body>
</html>
`;
}

/** «Manual del alumnado» is «Alumnado» in the tabs of the top bar. */
function tabLabel(title) {
  const short = title.replace(/^Manual de(?:l| la) /, '');
  return short.charAt(0).toUpperCase() + short.slice(1);
}

/** One colour of the diary per profile (the numbers of its phase colours in common.css). */
const WEB_COLORS = { alumno: 3, docente: 1, administracion: 7 };

function taskSection(task, group, size) {
  const eyebrow = group.title ? `<p class="eyebrow">${escapeHtml(group.title)}</p>` : '';
  const steps = task.steps.map((step, i) => stepItem(task, step, i + 1, size)).join('');
  const note = task.note ? ` <span class="note">${inline(task.note)}</span>` : '';
  return `<section class="task" id="${task.id}" aria-labelledby="${task.id}-h">
  ${eyebrow}<h2 id="${task.id}-h">${escapeHtml(task.title)}</h2>
  <p class="summary">${inline(task.summary)}${note}</p>
  ${steps ? `<ol class="steps">${steps}</ol>` : ''}
</section>
`;
}

function stepItem(task, step, number, size) {
  const action = step.action
    ? `<p class="do"><strong>${escapeHtml(step.actionLabel)}</strong> ${inline(step.action)}</p>`
    : '';
  const { width, height } = step.image ? size(step.image) : DEFAULT_SIZE;
  const image = step.image
    ? `<figure><button type="button" class="zoom" aria-label="Ampliar la captura del paso ${number}: ${escapeHtml(step.title)}" data-src="../${escapeHtml(step.image)}"><img src="../${escapeHtml(step.image)}" alt="${escapeHtml(step.alt)}" width="${width}" height="${height}" loading="lazy"></button></figure>`
    : '';
  return `<li class="step">
    <h3 id="${task.id}-${number}"><span class="n" aria-hidden="true">${number}</span>${escapeHtml(step.title)}</h3>
    <p>${inline(step.text)}</p>${action}${image}
  </li>`;
}

function sharedSection(group) {
  const items = group.links
    .map((link) => `<li><a href="../${link.file}/#${link.id}">${escapeHtml(link.title)}</a></li>`)
    .join('');
  return `<section class="task" id="${group.id}" aria-labelledby="${group.id}-h">
  <h2 id="${group.id}-h">${escapeHtml(group.title)}</h2>
  <p class="summary">${inline(group.intro)}</p>
  <ul class="shared">${items}</ul>
</section>
`;
}
