// The «Libro» view: the pure part. What goes on each page and in what order, how the blocks of a
// step are split into pages (by heights measured in the browser) and where the reader is.
// A plain script, like the rest of the diary, and tested in Node (book-pages.test.mjs).
const BookPages = (() => {
  const ROMAN = [
    'I',
    'II',
    'III',
    'IV',
    'V',
    'VI',
    'VII',
    'VIII',
    'IX',
    'X',
    'XI',
    'XII',
    'XIII',
    'XIV',
    'XV',
  ];
  /** The size of a desktop capture when its version does not say it (most are 1100 × 688). */
  const USUAL_SIZE = [1100, 688];
  const VOID = new Set(['br', 'img', 'hr', 'wbr']);

  /** One chapter per phase with steps, numbered after the phase. */
  function chapters(diary) {
    return diary.phases
      .map((p) => ({ ...p, roman: ROMAN[p.i], steps: diary.steps.filter((s) => s.phase === p.i) }))
      .filter((c) => c.steps.length);
  }

  /** The captures taken at a step. */
  function shotsOf(diary, id) {
    return diary.screens.flatMap((sc) =>
      sc.versions
        .filter((v) => v.step === id)
        .map((v) => ({ key: sc.key, name: sc.name, size: v.size ?? USUAL_SIZE })),
    );
  }

  /** The headline of a problem (its bold opening, without the colon), or all of it if it has none. */
  const headline = (html) => html.match(/^<strong>(.*?)[:.]?<\/strong>/)?.[1] ?? html;
  const paragraphs = (html) => [...html.matchAll(/<p>([\s\S]*?)<\/p>/g)].map((m) => m[1]);

  /**
   * The blocks of a step: what was done, its problems and validation on the left; its captures,
   * quote, figures and decisions on the right. A heading (`keep`) never ends a page.
   */
  function stepBlocks(diary, s) {
    const h3 = (text) => ({ kind: 'h3', text, keep: true });
    const left = [
      { kind: 'head', keep: true },
      h3('Qué se hizo'),
      ...paragraphs(s.what).map((html, i) => ({ kind: 'para', html, drop: i === 0 })),
    ];
    if (s.problems.length)
      left.push(
        h3('Problemas'),
        ...s.problems.map((html) => ({ kind: 'item', html: headline(html) })),
      );
    left.push(h3('Validación'));
    left.push(
      ...(s.validation.length
        ? s.validation.map((html) => ({ kind: 'item', html }))
        : paragraphs(s.how).map((html) => ({ kind: 'para', html }))),
    );
    const titles = Object.fromEntries(diary.decisions.map((d) => [d.id, d.title]));
    const right = [
      ...shotsOf(diary, s.id).map((shot) => ({ kind: 'plate', ...shot })),
      ...(s.quotes.length ? [{ kind: 'quote', html: s.quotes[0] }] : []),
      { kind: 'ledger' },
    ];
    if (s.decisions.length)
      right.push(
        h3('Decisiones'),
        ...s.decisions.map((id) => ({ kind: 'decision', id, title: titles[id] ?? '' })),
      );
    return { left, right };
  }

  /**
   * Splits blocks of the given heights into pages of `capacity`: indexes per page. A block marked
   * in `keep` goes to the next page with the one after it; one taller than a page gets its own.
   */
  function paginate(heights, keep, capacity) {
    const pages = [];
    let page = [];
    let used = 0;
    for (let i = 0; i < heights.length;) {
      let end = i;
      while (keep[end] && end + 1 < heights.length) end++;
      const group = heights.slice(i, end + 1).reduce((a, b) => a + b, 0);
      if (page.length && used + group > capacity) {
        pages.push(page);
        page = [];
        used = 0;
      }
      for (let k = i; k <= end; k++) page.push(k);
      used += group;
      i = end + 1;
    }
    if (page.length) pages.push(page);
    return pages;
  }

  /**
   * The pages of a step in reading order, as [side, index] of its blocks: the first left page (what
   * was done), the first right page (its captures and figures), and then what is left of both, one
   * page after another, so that no page of a step stays empty.
   */
  function stepPages(left, right, capacity) {
    const l = paginate(left.heights, left.keep, capacity);
    const r = paginate(right.heights, right.keep, capacity);
    const of = { left, right };
    const rest = [
      ...l
        .slice(1)
        .flat()
        .map((i) => ['left', i]),
      ...r
        .slice(1)
        .flat()
        .map((i) => ['right', i]),
    ];
    const more = paginate(
      rest.map(([s, i]) => of[s].heights[i]),
      rest.map(([s, i]) => !!of[s].keep[i]),
      capacity,
    ).map((page) => page.map((k) => rest[k]));
    const first = (pages, side) => (pages[0] ?? []).map((i) => [side, i]);
    return [first(l, 'left'), first(r, 'right'), ...more];
  }

  /** The sentences of a text, for a paragraph taller than a page; never inside an element. */
  function splitSentences(html) {
    const out = [];
    let depth = 0;
    let start = 0;
    for (const m of html.matchAll(/<(\/?)(\w+)[^>]*>|([.!?…])\s+(?=[¿¡«(<]?[A-ZÁÉÍÓÚÑ0-9<])/g)) {
      if (m[2]) {
        if (VOID.has(m[2].toLowerCase()) || m[0].endsWith('/>')) continue;
        depth += m[1] ? -1 : 1;
      } else if (depth === 0) {
        out.push(html.slice(start, m.index + 1));
        start = m.index + m[0].length;
      }
    }
    out.push(html.slice(start));
    return out.filter((t) => t.trim());
  }

  /**
   * The spreads of the book: the cover, the contents and, per chapter, its opener and one spread per
   * step, with as many more as its pages need (`pagesOf` gives them in reading order).
   */
  function book(diary, pagesOf) {
    const spreads = [
      { kind: 'cover', label: 'Portada' },
      { kind: 'toc', label: 'Índice' },
    ];
    for (const chapter of chapters(diary)) {
      spreads.push({
        kind: 'chapter',
        chapter,
        label: `Capítulo ${chapter.roman} · ${chapter.name}`,
      });
      for (const step of chapter.steps) {
        const pages = pagesOf(step);
        const parts = Math.max(1, Math.ceil(pages.length / 2));
        for (let part = 0; part < parts; part++)
          spreads.push({
            kind: 'step',
            step,
            chapter,
            part,
            parts,
            left: pages[2 * part] ?? [],
            right: pages[2 * part + 1] ?? [],
            label: `Paso ${step.id} · ${step.title}${part ? ' (sigue)' : ''}`,
          });
      }
    }
    return spreads;
  }
  const spreadOfChapter = (spreads, i) =>
    spreads.findIndex((sp) => sp.kind === 'chapter' && sp.chapter.i === i);
  const spreadOfStep = (spreads, id) =>
    spreads.findIndex((sp) => sp.kind === 'step' && sp.step.id === id);

  /** The next position: a spread at a time, or a page at a time on a narrow screen. */
  function move({ at, side }, dir, count, single) {
    if (!single) {
      const to = at + dir;
      return to >= 0 && to < count ? { at: to, side: 0 } : null;
    }
    let a = at;
    let s = side + dir;
    if (s > 1) [a, s] = [a + 1, 0];
    if (s < 0) [a, s] = [a - 1, 1];
    return a >= 0 && a < count ? { at: a, side: s } : null;
  }
  const moveTo = (end, count, single) =>
    end === 'first' ? { at: 0, side: 0 } : { at: count - 1, side: single ? 1 : 0 };

  /** The folio of a page: left pages even, right ones odd, as in print; 0 is the endpaper. */
  const folio = (at, side) => 2 * at + side;
  function where(spread, { at, side }, count, single) {
    const total = 2 * count - 1;
    if (single) {
      const n = folio(at, side);
      return n ? `${spread.label} · página ${n} de ${total}` : spread.label;
    }
    return at
      ? `${spread.label} · páginas ${folio(at, 0)} y ${folio(at, 1)} de ${total}`
      : `${spread.label} · página 1 de ${total}`;
  }

  return {
    ROMAN,
    chapters,
    shotsOf,
    stepBlocks,
    paginate,
    stepPages,
    splitSentences,
    book,
    spreadOfChapter,
    spreadOfStep,
    move,
    moveTo,
    folio,
    where,
  };
})();
