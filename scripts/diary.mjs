// npm run diary [-- --pdf]
// The project diary: reads docs/ and writes a static site to dist/diary/ (ignored by git), with the
// cover (index.html), the diary as a board of steps (diario/index.html) and the presentation
// (diario/laminas.html), plus the manuals as PDF (manuales/) and the presentation for the general
// public (presentacion/). With --pdf, also both presentations as a PDF.
// It is meant to be run when the project is closed (the PEC deliveries), so it
// gathers everything; nothing here is published by itself (step 7.0d, D-099).
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { chromium } from '@playwright/test';
import sharp from 'sharp';

import { selectCaptures, writeImages } from './diary/captures.mjs';
import { COVER, MILESTONES, MANUAL_PROFILES, PROMPT_TEXT, SLIDES } from './diary/content.mjs';
import { renderCover } from './diary/cover.mjs';
import { extract } from './diary/extract.mjs';
import { writeManualSites } from './manual/web-site.mjs';

const ROOT = process.cwd();
const SITE = join(ROOT, 'scripts', 'diary', 'site');
const OUT = join(ROOT, 'dist', 'diary');
/** The diary and the slides live in their own folder; the root of OUT is the cover. */
const DIARY_OUT = join(OUT, 'diario');
const COVER_SITE = join(ROOT, 'scripts', 'diary', 'cover');
const PDF_NAME = 'tutoria-presentacion.pdf';
/** The slides as a PDF are kept in the repository, so the published diary offers them without Chromium. */
const SAVED_PDF = join(ROOT, 'docs', 'diary', PDF_NAME);
/** The presentation for the general public: a static page of its own, with its PDF saved likewise. */
const PITCH_SITE = join(ROOT, 'scripts', 'diary', 'pitch');
const PITCH_OUT = join(OUT, 'presentacion');
const PITCH_PDF_NAME = 'tutoria-presentacion-publico.pdf';
const SAVED_PITCH_PDF = join(ROOT, 'docs', 'diary', PITCH_PDF_NAME);
/** The slides are drawn at this size and printed one per page. */
const SLIDE = { width: 1280, height: 720 };
const withPdf = process.argv.includes('--pdf');

rmSync(OUT, { recursive: true, force: true });
mkdirSync(DIARY_OUT, { recursive: true });

const data = extract(ROOT);
// The measured figure counts every test a loop writes; the one read from the specs, only its code
data.code.tests.e2e = Math.max(data.code.tests.e2e, data.totals.e2e);
const { screens, skipped } = await selectCaptures(data.screens, sharp);
data.screens = screens;
const images = await writeImages(screens, sharp, DIARY_OUT);
images.pug = 'favicon.svg';

// `<` is escaped so no text from docs/ can close the script.
const json = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
writeFileSync(
  join(DIARY_OUT, 'data.js'),
  `window.DIARY = ${json(data)};\nwindow.DIARY_TEXT = ${json({ prompts: PROMPT_TEXT, slides: SLIDES, milestones: MILESTONES, cover: COVER })};\nwindow.IMAGES = ${json(images)};\n`,
);
for (const file of readdirSync(SITE, { withFileTypes: true }))
  if (file.isFile()) copyFileSync(join(SITE, file.name), join(DIARY_OUT, file.name));
copyFileSync(join(ROOT, 'public', 'favicon.svg'), join(DIARY_OUT, 'favicon.svg'));
// The type of the «Libro» view, self-hosted from Fontsource (latin only).
mkdirSync(join(DIARY_OUT, 'fonts'), { recursive: true });
for (const style of ['normal', 'italic'])
  copyFileSync(
    join(
      ROOT,
      'node_modules',
      '@fontsource-variable',
      'eb-garamond',
      'files',
      `eb-garamond-latin-wght-${style}.woff2`,
    ),
    join(DIARY_OUT, 'fonts', style === 'normal' ? 'eb-garamond.woff2' : 'eb-garamond-italic.woff2'),
  );

console.log(
  `Diario en dist/diary/: ${data.steps.length} pasos, ${data.decisions.length} decisiones y ${screens.reduce((n, s) => n + s.versions.length, 0)} versiones de ${screens.length} pantallas.`,
);
if (skipped.length) console.log(`Capturas que no se muestran: ${skipped.join(', ')}.`);

cpSync(PITCH_SITE, PITCH_OUT, { recursive: true });
copyFileSync(join(ROOT, 'public', 'favicon.svg'), join(PITCH_OUT, 'favicon.svg'));

/** Prints a deck, one slide per page, and keeps a copy of the PDF in the repository. */
async function printDeck(browser, html, pdf, saved) {
  const page = await browser.newPage({ viewport: SLIDE, colorScheme: 'light' });
  await page.goto(`${pathToFileURL(html).href}?print`, { waitUntil: 'load' });
  await page.waitForSelector('html[data-ready="true"]');
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({
    path: pdf,
    width: `${SLIDE.width}px`,
    height: `${SLIDE.height}px`,
    printBackground: true,
    tagged: true,
  });
  await page.close();
  mkdirSync(dirname(saved), { recursive: true });
  copyFileSync(pdf, saved);
}

if (withPdf) {
  const browser = await chromium.launch();
  await printDeck(browser, join(DIARY_OUT, 'laminas.html'), join(DIARY_OUT, PDF_NAME), SAVED_PDF);
  await printDeck(
    browser,
    join(PITCH_OUT, 'index.html'),
    join(PITCH_OUT, PITCH_PDF_NAME),
    SAVED_PITCH_PDF,
  );
  await browser.close();
  console.log(`Presentaciones en PDF: diario/${PDF_NAME} y presentacion/${PITCH_PDF_NAME}.`);
}

// The cover goes last: it only offers the PDF of a presentation if it has been made or saved.
if (!withPdf && existsSync(SAVED_PDF)) copyFileSync(SAVED_PDF, join(DIARY_OUT, PDF_NAME));
if (!withPdf && existsSync(SAVED_PITCH_PDF))
  copyFileSync(SAVED_PITCH_PDF, join(PITCH_OUT, PITCH_PDF_NAME));
mkdirSync(join(OUT, 'manuales'), { recursive: true });
for (const profile of MANUAL_PROFILES) {
  const pdf = join(ROOT, 'docs', 'manual', `${profile}.pdf`);
  if (existsSync(pdf)) copyFileSync(pdf, join(OUT, 'manuales', `${profile}.pdf`));
}
// The thesis document, exported from Word by hand: the version of the last delivery.
cpSync(join(ROOT, 'docs', 'memoria'), join(OUT, 'memoria'), { recursive: true });
for (const file of ['common.css', 'theme.js', 'favicon.svg'])
  copyFileSync(join(DIARY_OUT, file), join(OUT, file));
const manuals = await writeManualSites({ root: ROOT, out: OUT, sharp });
console.log(`Manuales en la web: ${manuals.join(', ')}.`);
copyFileSync(join(COVER_SITE, 'portada.css'), join(OUT, 'portada.css'));
writeFileSync(
  join(OUT, 'index.html'),
  readFileSync(join(COVER_SITE, 'portada.html'), 'utf8').replace('<!--COVER-->', () =>
    renderCover(COVER, (path) => existsSync(join(OUT, path))),
  ),
);
// Nothing here is meant to be found by a search engine (the host's own headers are not ours to set).
writeFileSync(join(OUT, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
console.log('Portada en dist/diary/index.html.');
