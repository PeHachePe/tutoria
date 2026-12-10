import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

// book-pages.js is a plain browser script (the diary has no build step): it runs here in a context
// of its own and leaves its API in the global `BookPages`.
const context = createContext({});
runInContext(readFileSync(new URL('site/book-pages.js', import.meta.url), 'utf8'), context);
const B = runInContext('BookPages', context);
// Objects made in the other context have other prototypes: compare them as plain JSON.
const plain = (value) => JSON.parse(JSON.stringify(value));

const step = (id, phase, extra = {}) => ({
  id,
  phase,
  title: `Paso ${id}`,
  date: '2026-11-10',
  what: '<p>Primero.</p><p>Segundo.</p>',
  how: '<p>Cómo se validó.</p>',
  problems: ['<strong>Uno:</strong> detalle.'],
  validation: ['<strong>Bien:</strong> visto.'],
  quotes: ['Una frase.'],
  hHuman: 1.2,
  hClaude: 0.9,
  est: 2,
  usd: 3.5,
  unit: 100,
  lines: 400,
  commits: 2,
  decisions: ['D-001'],
  ...extra,
});
const DIARY = {
  phases: [
    { i: 0, name: 'Cimientos', short: 'Cimientos', from: '2026-11-06', to: '2026-11-07' },
    { i: 1, name: 'Vacía', short: 'Vacía' },
    { i: 2, name: 'Panel', short: 'Panel', from: '2026-11-08', to: '2026-11-09' },
  ],
  steps: [step('0.1', 0), step('2.1', 2), step('0.2', 0)],
  screens: [
    {
      key: '01-acceso',
      name: 'Acceso',
      versions: [{ step: '0.1', size: [1100, 688] }, { step: '2.1' }],
    },
  ],
  decisions: [{ id: 'D-001', title: 'Una decisión' }],
};

describe('chapters', () => {
  test('one per phase with steps, in the order of the phases, with its steps', () => {
    const out = B.chapters(DIARY);
    assert.deepEqual(plain(out.map((c) => [c.i, c.steps.map((s) => s.id)])), [
      [0, ['0.1', '0.2']],
      [2, ['2.1']],
    ]);
  });
  test('numbers them in Roman numerals from the phase, so a skipped phase keeps its number', () => {
    assert.deepEqual(plain(B.chapters(DIARY).map((c) => c.roman)), ['I', 'III']);
  });
});

describe('shotsOf', () => {
  test('lists the captures taken at the step, with their size or the usual one', () => {
    assert.deepEqual(plain(B.shotsOf(DIARY, '0.1')), [
      { key: '01-acceso', name: 'Acceso', size: [1100, 688] },
    ]);
    assert.deepEqual(plain(B.shotsOf(DIARY, '2.1')[0].size), [1100, 688]);
    assert.deepEqual(plain(B.shotsOf(DIARY, '0.2')), []);
  });
});

describe('stepBlocks', () => {
  const blocks = B.stepBlocks(DIARY, DIARY.steps[0]);
  const kinds = (list) => plain(list.map((b) => (b.kind === 'h3' ? `h3:${b.text}` : b.kind)));
  test('the left page tells what was done, the problems and the validation', () => {
    assert.deepEqual(kinds(blocks.left), [
      'head',
      'h3:Qué se hizo',
      'para',
      'para',
      'h3:Problemas',
      'item',
      'h3:Validación',
      'item',
    ]);
  });
  test('the first paragraph of what was done opens with the initial', () => {
    assert.deepEqual(
      plain(blocks.left.filter((b) => b.kind === 'para').map((b) => [b.html, !!b.drop])),
      [
        ['Primero.', true],
        ['Segundo.', false],
      ],
    );
  });
  test('a problem is told by its headline, as in the contents of a report', () => {
    const s = step('0.4', 0, {
      problems: ['<strong>Docker no estaba abierto:</strong> los tipos…', 'Sin titular.'],
    });
    assert.deepEqual(
      plain(
        B.stepBlocks(DIARY, s)
          .left.filter((b) => b.kind === 'item')
          .slice(0, 2)
          .map((b) => b.html),
      ),
      ['Docker no estaba abierto', 'Sin titular.'],
    );
  });
  test('the right page has the captures, the quote, the figures and the decisions', () => {
    assert.deepEqual(kinds(blocks.right), [
      'plate',
      'quote',
      'ledger',
      'h3:Decisiones',
      'decision',
    ]);
    assert.equal(blocks.right.at(-1).title, 'Una decisión');
  });
  test('headings stay with what follows them', () => {
    for (const b of [...blocks.left, ...blocks.right])
      assert.equal(!!b.keep, b.kind === 'h3' || b.kind === 'head', b.kind);
  });
  test('without validation, it is told how the step was validated', () => {
    const s = step('0.3', 0, { validation: [], problems: [], decisions: [], quotes: [] });
    const { left, right } = B.stepBlocks(DIARY, s);
    assert.deepEqual(kinds(left), [
      'head',
      'h3:Qué se hizo',
      'para',
      'para',
      'h3:Validación',
      'para',
    ]);
    assert.deepEqual(kinds(right), ['ledger']);
  });
});

describe('paginate', () => {
  test('fills each page in order and starts another when the next block does not fit', () => {
    assert.deepEqual(plain(B.paginate([40, 40, 30, 50], [], 100)), [
      [0, 1],
      [2, 3],
    ]);
  });
  test('a heading moves to the next page with the block it introduces', () => {
    assert.deepEqual(plain(B.paginate([60, 20, 40], [false, true, false], 100)), [[0], [1, 2]]);
  });
  test('a chain of kept blocks moves together', () => {
    assert.deepEqual(plain(B.paginate([50, 10, 10, 40], [false, true, true, false], 100)), [
      [0],
      [1, 2, 3],
    ]);
  });
  test('a block taller than a page still gets a page of its own', () => {
    assert.deepEqual(plain(B.paginate([20, 150, 20], [], 100)), [[0], [1], [2]]);
  });
  test('no blocks, no pages', () => {
    assert.deepEqual(plain(B.paginate([], [], 100)), []);
  });
});

describe('splitSentences', () => {
  test('splits a long text between its sentences', () => {
    assert.deepEqual(plain(B.splitSentences('Una frase. Otra más: sí. ¿Y la tercera? Fin')), [
      'Una frase.',
      'Otra más: sí.',
      '¿Y la tercera?',
      'Fin',
    ]);
  });
  test('never inside a tag or an element that is still open', () => {
    assert.deepEqual(
      plain(B.splitSentences('Mira <code>a. B</code> y <a href="x.y">D-1. Z</a>. Luego.')),
      ['Mira <code>a. B</code> y <a href="x.y">D-1. Z</a>.', 'Luego.'],
    );
  });
});

describe('stepPages', () => {
  const side = (heights, keep = []) => ({ heights, keep });
  test('the first left page and the first right page, then the rest of both, page after page', () => {
    // Left: three blocks of 60 (two pages); right: two of 70 (two pages); 100 per page.
    assert.deepEqual(plain(B.stepPages(side([60, 60, 30]), side([70, 70]), 100)), [
      [['left', 0]],
      [['right', 0]],
      [
        ['left', 1],
        ['left', 2],
      ],
      [['right', 1]],
    ]);
  });
  test('what is left of the text and of the right page share pages: none stays empty', () => {
    assert.deepEqual(plain(B.stepPages(side([90, 40, 40, 40]), side([50]), 100)), [
      [['left', 0]],
      [['right', 0]],
      [
        ['left', 1],
        ['left', 2],
      ],
      [['left', 3]],
    ]);
  });
  test('a step that fits in one spread has two pages', () => {
    assert.deepEqual(plain(B.stepPages(side([40]), side([40]), 100)), [
      [['left', 0]],
      [['right', 0]],
    ]);
  });
});

describe('book', () => {
  const pages = (s) => (s.id === '0.2' ? [['a'], ['c'], ['b']] : [['x'], ['y']]);
  const book = B.book(DIARY, pages);
  test('opens with the cover and the contents, then a chapter before its steps', () => {
    assert.deepEqual(
      plain(book.map((sp) => [sp.kind, sp.step?.id ?? sp.chapter?.i ?? null, sp.part ?? null])),
      [
        ['cover', null, null],
        ['toc', null, null],
        ['chapter', 0, null],
        ['step', '0.1', 0],
        ['step', '0.2', 0],
        ['step', '0.2', 1],
        ['chapter', 2, null],
        ['step', '2.1', 0],
      ],
    );
  });
  test('a step that needs more than one spread goes on in the next one, two pages at a time', () => {
    const [first, second] = book.filter((sp) => sp.step?.id === '0.2');
    assert.deepEqual(plain([first.left, first.right, second.left, second.right]), [
      ['a'],
      ['c'],
      ['b'],
      [],
    ]);
    assert.equal(first.label, 'Paso 0.2 · Paso 0.2');
    assert.equal(second.label, 'Paso 0.2 · Paso 0.2 (sigue)');
  });
  test('labels the cover, the contents and the chapters', () => {
    assert.deepEqual(plain(book.slice(0, 3).map((sp) => sp.label)), [
      'Portada',
      'Índice',
      'Capítulo I · Cimientos',
    ]);
  });
  test('finds the first spread of a chapter and of a step', () => {
    assert.equal(B.spreadOfChapter(book, 2), 6);
    assert.equal(B.spreadOfStep(book, '0.2'), 4);
    assert.equal(B.spreadOfStep(book, '9.9'), -1);
  });
});

describe('move', () => {
  test('two pages at a time: a spread forwards or back, never past the ends', () => {
    assert.deepEqual(plain(B.move({ at: 0, side: 0 }, 1, 3, false)), { at: 1, side: 0 });
    assert.deepEqual(plain(B.move({ at: 2, side: 0 }, -1, 3, false)), { at: 1, side: 0 });
    assert.equal(B.move({ at: 2, side: 0 }, 1, 3, false), null);
    assert.equal(B.move({ at: 0, side: 0 }, -1, 3, false), null);
  });
  test('one page at a time: the left page, then the right one, then the next spread', () => {
    assert.deepEqual(plain(B.move({ at: 0, side: 0 }, 1, 3, true)), { at: 0, side: 1 });
    assert.deepEqual(plain(B.move({ at: 0, side: 1 }, 1, 3, true)), { at: 1, side: 0 });
    assert.deepEqual(plain(B.move({ at: 1, side: 0 }, -1, 3, true)), { at: 0, side: 1 });
    assert.equal(B.move({ at: 2, side: 1 }, 1, 3, true), null);
    assert.equal(B.move({ at: 0, side: 0 }, -1, 3, true), null);
  });
  test('to an end: the first page or the last one', () => {
    assert.deepEqual(plain(B.moveTo('first', 3, true)), { at: 0, side: 0 });
    assert.deepEqual(plain(B.moveTo('last', 3, true)), { at: 2, side: 1 });
    assert.deepEqual(plain(B.moveTo('last', 3, false)), { at: 2, side: 0 });
  });
});

describe('where', () => {
  // As in a printed book, the left pages are even and the right ones odd; the endpaper has no number.
  test('says the spread and its pages, or the page on show', () => {
    const sp = { label: 'Paso 7.4j · Ficha del alumno' };
    assert.equal(
      B.where(sp, { at: 6, side: 0 }, 10, false),
      'Paso 7.4j · Ficha del alumno · páginas 12 y 13 de 19',
    );
    assert.equal(
      B.where(sp, { at: 6, side: 1 }, 10, true),
      'Paso 7.4j · Ficha del alumno · página 13 de 19',
    );
  });
  test('the endpaper is not counted', () => {
    const sp = { label: 'Portada' };
    assert.equal(B.where(sp, { at: 0, side: 0 }, 10, false), 'Portada · página 1 de 19');
    assert.equal(B.where(sp, { at: 0, side: 0 }, 10, true), 'Portada');
  });
  test('the folio of each page', () => {
    assert.deepEqual(
      plain([B.folio(0, 0), B.folio(0, 1), B.folio(6, 0), B.folio(6, 1)]),
      [0, 1, 12, 13],
    );
  });
});
