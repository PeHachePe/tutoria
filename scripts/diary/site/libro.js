// ======================= El libro: the diary as a hardback, leafed through page by page =======================
// The pure part (what goes on each page, the pagination, where the reader is) lives in book-pages.js.
// Here: the pages are measured in the browser, drawn and turned. Opened or closed and the page are
// kept for the session, so a reload stays where the reader was; the cover color, between visits.
// Everything here is private to the view: camino.js only sees renderLibro, bookKey and openAtStep.
const { renderLibro, bookKey, openAtStep } = (() => {
  const BOOK_COVERS = [
    ['marron', 'Marrón', '#5a3220'],
    ['rojo', 'Roja', '#6e2a1c'],
    ['azul', 'Azul', '#263656'],
    ['verde', 'Verde', '#2f4a2c'],
    ['ciruela', 'Ciruela', '#4e2a44'],
    ['caramelo', 'Caramelo', '#6a401d'],
  ];
  const BOOK_SESSION = 'diary-book';
  const BOOK_COVER = 'diary-book-cover';
  /** The turn of a leaf and the swing of the cover, in ms (as in libro.css), with a margin. */
  const TURN_MS = 900;
  const OPEN_MS = 1300;
  /** How far a finger has to slide to turn the page. */
  const SWIPE_PX = 50;
  const bk = {
    spreads: [],
    pos: { at: 0, side: 0 },
    state: 'closed',
    busy: false,
    size: '',
    ready: null,
  };
  const dayMonth = (iso) =>
    new Date(`${iso}T12:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
  const narrow = () => matchMedia('(max-width: 760px)').matches;
  const calm = () => reduced || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FLEURON =
    '<svg class="fleuron" viewBox="0 0 120 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M2 8c14-8 22 8 36 0 6-4 10-4 14 0M118 8c-14-8-22 8-36 0-6-4-10-4-14 0"/><path d="M60 2l5 6-5 6-5-6z" fill="currentColor"/></svg>';
  const cameo = (size) =>
    `<span class="cameo" style="--s:${size}"><img src="${IMG.pug}" alt="" width="64" height="64"></span>`;
  const CORNER =
    '<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4h30M4 4v30"/><path d="M4 4c18 2 26 10 28 28-18-2-26-10-28-28z" fill="currentColor" fill-opacity=".35"/><path d="M34 4c9 0 13 7 8 11-4 3-9 0-7-4"/><path d="M4 34c0 9 7 13 11 8 3-4 0-9-4-7"/><circle cx="34" cy="34" r="2.6" fill="currentColor"/><path d="M40 40c6 0 8 6 4 8"/></g>';

  // ---------------------------------------------------------------- what is drawn on a page
  function blockHtml(b, s, { measure = false } = {}) {
    switch (b.kind) {
      case 'head':
        return `<p class="kicker">Paso ${esc(s.id)}</p><h2>${esc(s.title)}</h2><p class="date">Día ${dayN(s.date)} · ${dLong(s.date)}</p>`;
      case 'h3':
        return `<h3>${esc(b.text)}</h3>`;
      case 'para':
        return `<p class="${b.drop ? 'drop' : ''}">${b.html}</p>`;
      case 'item':
        return `<p class="item${b.cont ? ' cont' : ''}">${b.html}</p>`;
      case 'plate': {
        const [w, h] = b.size;
        const src = measure ? '' : `src="${IMG[`${b.key}/${s.id}/d`]}" `;
        return `<figure class="plate"><a href="#pantallas/${b.key}/${encodeURIComponent(s.id)}"><img ${src}alt="${esc(b.name)} en el paso ${esc(s.id)}" width="${w}" height="${h}" style="aspect-ratio:${w}/${h}" loading="lazy" decoding="async"></a><figcaption>${esc(b.name)}</figcaption></figure>`;
      }
      case 'quote':
        return `<p class="epigraph">${b.html}</p>`;
      case 'ledger':
        return `<table class="ledger"><caption>Cifras del paso</caption><tbody>
        <tr><th scope="row">Horas del autor</th><td>${fmt(s.hHuman, 1)} h</td></tr>
        <tr><th scope="row">Horas de Claude</th><td>${fmt(s.hClaude, 1)} h</td></tr>
        ${s.est ? `<tr class="plan"><th scope="row">Estimado en el plan</th><td>≈ ${fmt(s.est, 1)} h</td></tr>` : ''}
        <tr><th scope="row">Coste equivalente</th><td>${fmt(s.usd, 2)} $</td></tr>
        <tr><th scope="row">Tests unitarios</th><td>${fmt(s.unit)}</td></tr>
        ${s.e2e ? `<tr><th scope="row">Tests e2e</th><td>${fmt(s.e2e)}</td></tr>` : ''}
        <tr><th scope="row">Líneas cambiadas</th><td>${fmt(s.lines)}</td></tr>
        <tr><th scope="row">Commits</th><td>${fmt(s.commits)}</td></tr>
      </tbody></table>`;
      case 'decision':
        return `<p class="item decision"><a class="dref" href="#decisiones/${b.id}">${b.id}</a> · ${esc(b.title)}</p>`;
    }
    return '';
  }
  const blocksHtml = (blocks, s) =>
    blocks.map((b) => `<div class="blk">${blockHtml(b, s)}</div>`).join('');
  /** A page: its paper, then the running head, the body and the folio (the three rows of .sheet). */
  function sheet(cls, rh, body, n) {
    const head = rh
      ? `<p class="rh"><span>${rh[0]}</span><span>${rh[1]}</span></p>`
      : '<span></span>';
    const folio = n ? `<p class="folio">${n}</p>` : '<span></span>';
    return `<div class="paper"></div><div class="sheet ${cls}">${head}<div class="body">${body}</div>${folio}</div>`;
  }
  const blankBody = `<div class="blank">${FLEURON}</div>`;

  /** The page of a spread on one side (0 left, 1 right): its classes, its content and its name. */
  /**
   * Who, where and when on the title page, from the facts of the cover: «Abraham F. · tutora Anna F.»,
   * «Máster … · UOC» and «Curso 2026-27 · Diciembre de 2026» (its month is said by the dates below).
   */
  function titleFacts(C) {
    const [author, tutor = ''] = C.facts[0].split(' · ');
    const [master, school = ''] = C.facts[1].split(' · ');
    const [course] = C.facts[2].split(' · ');
    const tutorLine = tutor.charAt(0).toUpperCase() + tutor.slice(1).replace(/^(\S+) /, '$1: ');
    return `<p class="who"><b>${esc(author)}</b></p><p class="who">${esc(tutorLine)}</p><p class="sub">${esc(master)}<br>${esc(school)} · ${esc(course)}</p>`;
  }
  function pageAt(at, side) {
    const sp = bk.spreads[at];
    const n = BookPages.folio(at, side);
    const name = n ? `Página ${n}` : 'Guarda';
    const C = TEXT.cover;
    switch (sp.kind) {
      case 'cover':
        return side
          ? {
              name,
              html: sheet(
                'title',
                null,
                `<p class="over">${esc(C.kind)}</p><h2>${esc(C.title)}</h2><p class="sub">${esc(C.tagline)}</p>${FLEURON}${titleFacts(C)}<p class="sub">Del ${dayMonth(D.totals.from)} al ${dayMonth(D.totals.to)} de ${D.totals.to.slice(0, 4)}</p><p class="tally">${D.totals.steps} pasos · ${D.totals.days} días · ${fmt(D.totals.commits)} commits</p>`,
                0,
              ),
            }
          : {
              name,
              endpaper: true,
              html: `<div class="pattern"></div>${sheet('', null, cameo('110px'), 0)}`,
            };
      case 'toc':
        return side
          ? {
              name,
              html: sheet(
                '',
                ['Cómo leerlo', ''],
                `<h2>Cómo leerlo</h2>${FLEURON}<p class="drop">Cada capítulo es una fase del plan y cada doble página, un paso: a la izquierda, qué se hizo, los problemas que salieron y cómo se validó; a la derecha, sus capturas, sus cifras y sus decisiones. Lo que no cabe sigue en la hoja siguiente.</p><p>Las hojas se pasan con las flechas del teclado, pulsando la mitad exterior de la página o deslizando el dedo. El índice lleva a cada capítulo, y cada capítulo, a sus pasos.</p>`,
                n,
              ),
            }
          : {
              name,
              html: sheet(
                '',
                ['Índice', 'Capítulos'],
                `<h2>Índice</h2>${FLEURON}<ol class="toc">${BookPages.chapters(D)
                  .map((c) => {
                    const k = BookPages.spreadOfChapter(bk.spreads, c.i);
                    return `<li><button type="button" data-chapter="${c.i}"><span class="n">${c.roman}</span><span class="t">${esc(c.name)}</span><span class="p">${BookPages.folio(k, 0)}</span></button></li>`;
                  })
                  .join('')}</ol>`,
                n,
              ),
            };
      case 'chapter': {
        const c = sp.chapter;
        return side
          ? {
              name,
              html: sheet(
                '',
                [`Capítulo ${c.roman}`, 'Pasos'],
                `<ol class="chlist">${c.steps.map((s) => `<li><button type="button" data-step="${esc(s.id)}"><b>${esc(s.id)}</b><span class="t">${esc(s.title)}</span></button></li>`).join('')}</ol>`,
                n,
              ),
            }
          : {
              name,
              html: sheet(
                'opener',
                null,
                `<p class="cap">Capítulo</p><p class="num">${c.roman}</p><h2>${esc(c.name)}</h2>${FLEURON}<p><i>Del ${dLong(c.from)} al ${dLong(c.to)}</i></p><p>${c.steps.length} ${c.steps.length === 1 ? 'paso' : 'pasos'} · ${fmt(c.human, 1)} h del autor · plan ≈ ${fmt(c.est, 0)} h</p>`,
                n,
              ),
            };
      }
      default: {
        const s = sp.step;
        const more = sp.part ? ' (sigue)' : '';
        const blocks = side ? sp.right : sp.left;
        const rh = side
          ? [dLong(s.date), `Paso ${esc(s.id)}${more}`]
          : [`Cap. ${sp.chapter.roman} · ${esc(sp.chapter.short)}`, `Paso ${esc(s.id)}${more}`];
        return { name, html: sheet('', rh, blocks.length ? blocksHtml(blocks, s) : blankBody, n) };
      }
    }
  }

  // ---------------------------------------------------------------- measuring and paginating
  /**
   * Lays the book out for the current size of a page: every block of every step is measured at
   * once in a hidden page, a block taller than a page is cut between sentences, and the steps are
   * paginated. The fonts are awaited first, or the heights would be those of the fallback.
   */
  async function layout() {
    await Promise.all([
      document.fonts.load('16px "EB Garamond"'),
      document.fonts.load('italic 16px "EB Garamond"'),
    ]).catch(() => {});
    const m = bk.measure;
    m.innerHTML = sheet('', ['·', '·'], '', 1);
    const body = $('.body', m);
    const capacity = body.clientHeight - 1;
    const steps = BookPages.chapters(D).flatMap((c) => c.steps);
    const parts = steps.map((s) => BookPages.stepBlocks(D, s));
    body.innerHTML = parts
      .map((p, i) =>
        [...p.left, ...p.right]
          .map((b) => `<div class="blk">${blockHtml(b, steps[i], { measure: true })}</div>`)
          .join(''),
      )
      .join('');
    const heights = [...body.children].map((el) => el.getBoundingClientRect().height);
    const pages = new Map();
    let k = 0;
    steps.forEach((s, i) => {
      const sides = {};
      for (const side of ['left', 'right']) {
        let blocks = parts[i][side];
        let hs = blocks.map(() => heights[k++]);
        if (hs.some((h) => h > capacity)) [blocks, hs] = cut(blocks, hs, s, body, capacity);
        sides[side] = { blocks, heights: hs, keep: blocks.map((b) => !!b.keep) };
      }
      const order = BookPages.stepPages(sides.left, sides.right, capacity);
      pages.set(
        s.id,
        order.map((page) => page.map(([side, j]) => sides[side].blocks[j])),
      );
    });
    body.innerHTML = '';
    bk.spreads = BookPages.book(D, (s) => pages.get(s.id));
    bk.size = pageSize();
  }
  /** Splits the paragraphs taller than a page into pieces that fit, between sentences. */
  function cut(blocks, hs, s, body, capacity) {
    const out = [];
    const outH = [];
    const probe = (b) => {
      body.innerHTML = `<div class="blk">${blockHtml(b, s, { measure: true })}</div>`;
      return body.firstElementChild.getBoundingClientRect().height;
    };
    blocks.forEach((b, i) => {
      if (hs[i] <= capacity || (b.kind !== 'para' && b.kind !== 'item')) {
        out.push(b);
        outH.push(hs[i]);
        return;
      }
      let chunk = '';
      const piece = (html) => ({ ...b, html, drop: b.drop && !chunkCount, cont: chunkCount > 0 });
      let chunkCount = 0;
      for (const sentence of BookPages.splitSentences(b.html)) {
        const next = chunk ? `${chunk} ${sentence}` : sentence;
        if (chunk && probe(piece(next)) > capacity) {
          const done = piece(chunk);
          out.push(done);
          outH.push(probe(done));
          chunkCount++;
          chunk = sentence;
        } else chunk = next;
      }
      const last = piece(chunk);
      out.push(last);
      outH.push(probe(last));
    });
    return [out, outH];
  }
  const pageSize = () => `${bk.pr.clientWidth}x${bk.pr.clientHeight}`;

  // ---------------------------------------------------------------- drawing and turning
  function fill(el, pg) {
    el.className = `page ${el === bk.pl ? 'left' : 'right'}${pg?.endpaper ? ' endpaper' : ''}`;
    el.innerHTML = pg?.html ?? '';
    if (pg) el.setAttribute('aria-label', pg.name);
  }
  const face = (pg, cls) =>
    `<div class="face ${cls}${pg.endpaper ? ' endpaper' : ''}">${pg.html}</div>`;
  const whereText = () =>
    BookPages.where(bk.spreads[bk.pos.at], bk.pos, bk.spreads.length, narrow());
  function show() {
    const { at, side } = bk.pos;
    if (narrow()) {
      fill(bk.pl, null);
      fill(bk.pr, pageAt(at, side));
    } else {
      fill(bk.pl, pageAt(at, 0));
      fill(bk.pr, pageAt(at, 1));
    }
    const done = at / Math.max(1, bk.spreads.length - 1);
    bk.book.style.setProperty('--read', 2 + Math.round(done * 10));
    bk.book.style.setProperty('--unread', 2 + Math.round((1 - done) * 10));
    $('.side.to-prev', bk.view).disabled = !BookPages.move(bk.pos, -1, bk.spreads.length, narrow());
    $('.side.to-next', bk.view).disabled = !BookPages.move(bk.pos, 1, bk.spreads.length, narrow());
    save();
  }
  const announce = (prefix = '') => (bk.live.textContent = prefix + whereText());
  function go(dir) {
    if (bk.busy || bk.state !== 'opened') return;
    const to = BookPages.move(bk.pos, dir, bk.spreads.length, narrow());
    if (to) turn(to, dir);
  }
  function goTo(at, side = 0) {
    if (bk.busy || at < 0 || (at === bk.pos.at && side === bk.pos.side)) return;
    turn({ at, side }, Math.sign(at - bk.pos.at || side - bk.pos.side));
  }
  /** Calls `fn` once: when the animation ends or, if the tab is in the background, after `ms`. */
  function whenDone(el, ms, fn) {
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      fn();
    };
    el.addEventListener('animationend', (e) => e.target === el && end());
    el.addEventListener(
      'transitionend',
      (e) => e.target === el && e.propertyName === 'transform' && end(),
    );
    setTimeout(end, ms + 300);
  }
  function turn(to, dir) {
    if (calm()) {
      bk.pos = to;
      show();
      bk.book.classList.remove('fading');
      void bk.book.offsetWidth;
      bk.book.classList.add('fading');
      return announce();
    }
    bk.busy = true;
    bk.book.classList.add('turning');
    const leaf = document.createElement('div');
    const from = bk.pos;
    if (!narrow()) {
      if (dir > 0) {
        leaf.className = 'leaf fwd';
        leaf.innerHTML = face(pageAt(from.at, 1), 'r top') + face(pageAt(to.at, 0), 'l under');
        fill(bk.pr, pageAt(to.at, 1));
      } else {
        leaf.className = 'leaf back';
        leaf.innerHTML = face(pageAt(from.at, 0), 'l top') + face(pageAt(to.at, 1), 'r under');
        fill(bk.pl, pageAt(to.at, 0));
      }
    } else {
      // One page at a time: the leaf lifts off to the left, or comes back from it.
      const blank = { html: '<div class="paper"></div>' };
      const top = dir > 0 ? pageAt(from.at, from.side) : pageAt(to.at, to.side);
      leaf.className = 'leaf fwd';
      leaf.innerHTML = face(top, 'r top') + face(blank, 'r under');
      if (dir > 0) fill(bk.pr, pageAt(to.at, to.side));
      else leaf.style.animationDirection = 'reverse';
    }
    bk.book.append(leaf);
    whenDone(leaf, TURN_MS, () => {
      leaf.remove();
      bk.book.classList.remove('turning');
      bk.busy = false;
      bk.pos = to;
      show();
      announce();
    });
  }

  // ---------------------------------------------------------------- the cover: closed, opening, opened
  function setState(state) {
    bk.state = state;
    bk.wrap.classList.remove('closed', 'opening', 'opened');
    bk.wrap.classList.add(state);
    bk.view.classList.toggle('closed-book', state === 'closed');
    // One button opens and closes it: its icon and its name say what it will do.
    const what = state === 'closed' ? 'Abrir el libro' : 'Cerrar el libro';
    bk.toggle.setAttribute('aria-label', what);
    bk.toggle.title = what;
  }
  function reveal() {
    for (const [el, delay] of [
      [bk.pr, 650],
      [bk.pl, 900],
    ]) {
      el.style.setProperty('--d', `${delay}ms`);
      $$('.sheet > *', el).forEach((c, i) => c.style.setProperty('--i', i));
      el.classList.add('reveal');
    }
    setTimeout(() => [bk.pl, bk.pr].forEach((el) => el.classList.remove('reveal')), OPEN_MS + 1200);
  }
  /** Opens the cover. Opened from the keyboard, the focus goes on to the arrow that turns the page. */
  function open(byKey = false) {
    if (bk.state !== 'closed') return;
    const opened = () => {
      setState('opened');
      save();
      announce('Libro abierto · ');
      if (byKey) $('.side.to-next', bk.view).focus({ preventScroll: true });
    };
    if (calm()) return opened();
    setState('opening');
    reveal();
    whenDone(bk.front, OPEN_MS, opened);
  }
  function close() {
    setState('closed');
    bk.pos = { at: 0, side: 0 };
    show();
    bk.live.textContent = 'Libro cerrado';
    bk.front.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- remembering
  const spreadKey = (sp) =>
    sp.kind === 'chapter'
      ? `c:${sp.chapter.i}`
      : sp.kind === 'step'
        ? `s:${sp.step.id}:${sp.part}`
        : sp.kind;
  function save() {
    try {
      sessionStorage.setItem(
        BOOK_SESSION,
        JSON.stringify({
          open: bk.state !== 'closed',
          key: spreadKey(bk.spreads[bk.pos.at]),
          side: bk.pos.side,
        }),
      );
    } catch {}
  }
  function saved() {
    try {
      return JSON.parse(sessionStorage.getItem(BOOK_SESSION)) ?? {};
    } catch {
      return {};
    }
  }
  /** The position of a remembered spread in the current pagination (its first part if it has fewer). */
  function find({ key, side = 0 }) {
    let at = bk.spreads.findIndex((sp) => spreadKey(sp) === key);
    if (at < 0 && key?.startsWith('s:')) at = BookPages.spreadOfStep(bk.spreads, key.split(':')[1]);
    return { at: Math.max(0, at), side: narrow() ? side : 0 };
  }
  function setCover(cover) {
    const c = BOOK_COVERS.some(([k]) => k === cover) ? cover : BOOK_COVERS[0][0];
    bk.view.dataset.cover = c;
    $(`.covers input[value="${c}"]`, bk.view).checked = true;
    store.set(BOOK_COVER, c);
  }

  // ---------------------------------------------------------------- the view
  function renderLibro() {
    const v = $('#v-libro');
    const C = TEXT.cover;
    const [author] = C.facts[0].split(' · ');
    const school = C.facts[1].split(' · ').at(-1);
    v.innerHTML = `
    <div class="book-bar">
      <button class="book-toggle" type="button" id="book-toggle" aria-label="Abrir el libro" title="Abrir el libro"><svg class="shut" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M6 3.5h11.5v15H6a2 2 0 0 0-2 2v-15a2 2 0 0 1 2-2z"/><path d="M4 20.5a2 2 0 0 0 2 2h11.5v-4"/><path d="M9 8h5.5M9 11h4"/></svg><svg class="open" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M12 6.5C10 5 7 4.5 3 5v13c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5z"/><path d="M12 6.5v13"/></svg></button>
      <fieldset class="covers"><legend class="sr-only">Color de la tapa</legend>${BOOK_COVERS.map(
        ([k, name, color]) =>
          `<label style="--swatch:${color}" title="Tapa ${name.toLowerCase()}"><input type="radio" name="book-cover" value="${k}"><span class="sr-only">${name}</span></label>`,
      ).join('')}</fieldset>
    </div>
    <div class="book-stage">
      <div class="book-wrap closed" id="book-wrap">
        <button type="button" class="side to-prev" data-go="-1" aria-label="Página anterior"><span>‹</span></button>
        <button type="button" class="side to-next" data-go="1" aria-label="Página siguiente"><span>›</span></button>
        <div class="book" id="book" role="group" aria-roledescription="libro" aria-label="Diario de TutorIA">
          <div class="case" aria-hidden="true"></div>
          <div class="edges left" aria-hidden="true"></div>
          <div class="edges right" aria-hidden="true"></div>
          <div class="page left" id="book-pl" role="group"></div>
          <div class="page right" id="book-pr" role="group"></div>
          <div class="page right measure" id="book-measure" aria-hidden="true"></div>
          <div class="spine" aria-hidden="true"></div>
          <button type="button" class="front" id="book-front">
            <span class="sr-only">Abrir el libro: </span>
            <span class="out">
              <span class="cover-frame"></span>
              ${['tl', 'tr', 'bl', 'br'].map((c) => `<svg class="corner ${c}" viewBox="0 0 64 64" aria-hidden="true">${CORNER}</svg>`).join('')}
              <span class="over">Diario del proyecto</span>
              <span class="ttl">${esc(C.title)}</span>
              <svg class="cdiv" viewBox="0 0 120 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.2"><path d="M2 8c14-8 22 8 36 0 6-4 10-4 14 0M118 8c-14-8-22 8-36 0-6-4-10-4-14 0"/><path d="M60 2l5 6-5 6-5-6z" fill="currentColor"/></svg>
              ${cameo('34cqi')}
              <span class="under">${esc(author)} · ${esc(school)} · ${D.totals.to.slice(0, 4)}</span>
            </span>
            <span class="inn"><span class="paste"></span></span>
          </button>
          <span class="twinkle t1" aria-hidden="true">✦</span>
          <span class="twinkle t2" aria-hidden="true">✦</span>
          <span class="twinkle t3" aria-hidden="true">✦</span>
        </div>
      </div>
      <p class="book-hint">Pulsa el libro o <kbd>→</kbd> para abrirlo</p>
    </div>
    <p class="sr-only" id="book-live" aria-live="polite"></p>`;
    Object.assign(bk, {
      view: v,
      wrap: $('#book-wrap'),
      book: $('#book'),
      pl: $('#book-pl'),
      pr: $('#book-pr'),
      measure: $('#book-measure'),
      front: $('#book-front'),
      toggle: $('#book-toggle'),
      live: $('#book-live'),
    });
    setCover(store.get(BOOK_COVER, BOOK_COVERS[0][0]));
    // Opened or closed is set before the first paint, with no transition: a reload never swings the cover.
    const last = saved();
    v.classList.add('still');
    if (last.open) setState('opened');
    else setState('closed');
    requestAnimationFrame(() => requestAnimationFrame(() => v.classList.remove('still')));
    bk.ready = layout().then(() => {
      bk.pos = find(last);
      show();
    });
    bindBook();
  }

  function bindBook() {
    const v = bk.view;
    v.addEventListener('click', (e) => {
      // A click made with Enter or Space has no pointer: its detail is 0.
      if (e.target.closest('#book-front')) return open(e.detail === 0);
      if (e.target.closest('#book-toggle'))
        return bk.state === 'closed' ? open(e.detail === 0) : close();
      const turnBtn = e.target.closest('[data-go]');
      if (turnBtn) return go(+turnBtn.dataset.go);
      const ch = e.target.closest('[data-chapter]');
      if (ch) return goTo(BookPages.spreadOfChapter(bk.spreads, +ch.dataset.chapter));
      const st = e.target.closest('[data-step]');
      if (st) return goTo(BookPages.spreadOfStep(bk.spreads, st.dataset.step));
      // A decision opens over the book, so the reader does not lose the page.
      const dref = e.target.closest('a.dref');
      if (dref) {
        e.preventDefault();
        return openDecision(dref.getAttribute('href').split('/')[1]);
      }
      const dir = zoneAt(e);
      if (dir) go(dir === 'next' ? 1 : -1);
    });
    v.addEventListener('change', (e) => {
      if (e.target.name === 'book-cover') setCover(e.target.value);
    });
    // The turning zone is the outer half of each page (a third, one page at a time). It is worked out
    // from the pointer, so nothing covers the page: its links and buttons still work.
    bk.book.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') bk.wrap.dataset.zone = zoneAt(e);
    });
    bk.book.addEventListener('pointerleave', () => (bk.wrap.dataset.zone = ''));
    let x0 = null;
    bk.book.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse') x0 = e.clientX;
    });
    bk.book.addEventListener('pointerup', (e) => {
      if (x0 === null) return;
      const dx = e.clientX - x0;
      x0 = null;
      if (Math.abs(dx) > SWIPE_PX) go(dx < 0 ? 1 : -1);
    });
    let timer = null;
    addEventListener('resize', () => {
      clearTimeout(timer);
      timer = setTimeout(relayout, 200);
    });
  }
  function zoneAt(e) {
    if (bk.state !== 'opened' || e.target.closest('button, a, input')) return '';
    const r = bk.book.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const edge = narrow() ? 1 / 3 : 1 / 4;
    const dir = x > 1 - edge ? 'next' : x < edge ? 'prev' : '';
    return dir && !$(`.side.to-${dir}`, bk.view).disabled ? dir : '';
  }
  /** A new size of page lays the book out again, keeping the spread the reader was on. */
  async function relayout() {
    if (bk.view.hidden || bk.busy || !bk.spreads.length) return;
    if (pageSize() === bk.size) return show();
    const here = { key: spreadKey(bk.spreads[bk.pos.at]), side: bk.pos.side };
    await layout();
    bk.pos = find(here);
    show();
  }
  /** The keys of the view: ← → (and Re Pág, Av Pág) turn, Inicio and Fin go to the ends. */
  function bookKey(k) {
    if (bk.state === 'closed') {
      if (k !== 'ArrowRight' && k !== 'PageDown') return false;
      open(true);
      return true;
    }
    const n = bk.spreads.length;
    if (k === 'ArrowRight' || k === 'PageDown') go(1);
    else if (k === 'ArrowLeft' || k === 'PageUp') go(-1);
    else if (k === 'Home' || k === 'End') {
      const to = BookPages.moveTo(k === 'Home' ? 'first' : 'last', n, narrow());
      goTo(to.at, to.side);
    } else return false;
    return true;
  }
  /** `#libro/<step>` opens the book at that step. */
  function openAtStep(id) {
    bk.ready?.then(() => {
      const at = BookPages.spreadOfStep(bk.spreads, id);
      if (at < 0) return;
      setState('opened');
      bk.pos = { at, side: 0 };
      show();
      announce();
    });
  }

  return { renderLibro, bookKey, openAtStep };
})();
