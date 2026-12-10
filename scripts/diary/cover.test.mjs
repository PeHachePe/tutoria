import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { renderCover, resolveEntries } from './cover.mjs';

const COVER = {
  kind: 'Trabajo Fin de Máster',
  title: 'TutorIA',
  tagline: 'Un <tutor>',
  facts: ['Abraham F. · tutora Anna F.', 'UOC'],
  primary: [
    { id: 'app', label: 'Abrir la aplicación', url: 'https://a.b/' },
    { id: 'diary', label: 'Ver el diario', url: 'diario/' },
    { id: 'demo', label: 'Probar la demo', url: null },
  ],
  links: [
    { id: 'slides', label: 'Presentación', url: 'diario/laminas.html', pdf: 'diario/x.pdf' },
    {
      id: 'manuals',
      label: 'Manuales',
      items: [
        { label: 'alumnado', pdf: 'manuales/alumno.pdf', web: null },
        { label: 'docente', pdf: 'manuales/docente.pdf', web: 'manuales/docente/' },
      ],
    },
    { id: 'thesis', label: 'Memoria', url: null },
  ],
};

describe('resolveEntries', () => {
  it('marks an entry without a URL as coming soon, but not one with items', () => {
    const [slides, manuals, thesis] = resolveEntries(COVER.links, () => true);
    assert.equal(slides.soon, false);
    assert.equal(manuals.soon, false);
    assert.equal(thesis.soon, true);
  });

  it('drops a PDF that is not in the output', () => {
    const [slides] = resolveEntries(COVER.links, (path) => path !== 'diario/x.pdf');
    assert.equal(slides.pdf, null);
  });

  it('keeps the web version of a manual only when it has one', () => {
    const { items } = resolveEntries(COVER.links, () => true)[1];
    assert.equal(items[0].web, null);
    assert.equal(items[1].web, 'manuales/docente/');
  });

  it('drops the PDF of a manual that is missing', () => {
    const { items } = resolveEntries(COVER.links, (path) => !path.includes('alumno'))[1];
    assert.equal(items[0].pdf, null);
  });
});

describe('renderCover', () => {
  const html = renderCover(COVER, () => true);

  it('escapes the texts', () => {
    assert.ok(html.includes('Un &lt;tutor&gt;'));
    assert.ok(!html.includes('<tutor>'));
  });

  it('opens external links in a new tab and internal ones in the same', () => {
    assert.ok(html.includes('href="https://a.b/" target="_blank" rel="noopener"'));
    assert.ok(!html.includes('href="diario/" target'));
  });

  it('shows what has no URL as coming soon, without a link', () => {
    assert.ok(html.includes('Probar la demo · próximamente'));
    assert.ok(html.includes('Memoria · próximamente'));
    assert.ok(!html.includes('href="null"'));
  });

  it('links a manual to its PDF, and to its web version as well when it has one', () => {
    assert.ok(html.includes('href="manuales/alumno.pdf"'));
    assert.ok(html.includes('href="manuales/docente/"'));
    assert.ok(html.includes('href="manuales/docente.pdf"'));
  });

  it('shows a manual without PDF or web as coming soon', () => {
    const none = renderCover(COVER, (path) => !path.includes('alumno'));
    assert.ok(none.includes('alumnado · próximamente'));
  });
});
