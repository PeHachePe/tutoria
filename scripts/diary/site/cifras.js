// The figures of the code (D.code, calculated by code-stats.mjs when the diary is generated),
// drawn once for the board (a tile of «Cifras») and for the slides.
const CODE = D.code;
const LANGS = {
  ts: ['TypeScript', 'ph0'],
  sql: ['SQL', 'ph2'],
  html: ['HTML', 'ph1'],
  css: ['SCSS y CSS', 'ph4'],
  js: ['JavaScript de los scripts', 'ph6'],
};
/** Tests by kind: key of CODE.tests, label and color. The tasks of the manual are not tests. */
const TEST_KINDS = [
  ['unit', 'unitarios', 'ph5'],
  ['e2e', 'de extremo a extremo', 'ph3'],
  ['pgtap', 'de base de datos (pgTAP)', 'ph2'],
  ['deno', 'de las Edge Functions', 'ph1'],
  ['scripts', 'de los scripts', 'ph6'],
  ['smoke', 'smoke (web publicada)', 'ph4'],
];
const MANUAL_TASKS = CODE.tests.manual;
const TOTAL_TESTS = TEST_KINDS.reduce((total, [key]) => total + CODE.tests[key], 0);
const pct = (share, digits = 0) => `${fmt(share * 100, digits)} %`;

function testBars() {
  const max = Math.max(...TEST_KINDS.map(([key]) => CODE.tests[key]));
  return `<div class="cf-bars" role="list" aria-label="Tests por tipo">${TEST_KINDS.map(
    ([key, label, tone]) =>
      `<div class="cf-bar ${tone}" role="listitem"><span class="nm">${esc(label)}</span><span class="tr"><i style="width:${Math.max(1.5, (CODE.tests[key] / max) * 100)}%"></i></span><b>${fmt(CODE.tests[key])}</b></div>`,
  ).join('')}</div>`;
}

/** A bar split in segments; `parts` are [label, value, tone]. */
function stack(parts, label) {
  const total = parts.reduce((sum, [, value]) => sum + value, 0);
  return `<div class="cf-stack" role="img" aria-label="${esc(label)}">${parts
    .map(
      ([name, value, tone]) =>
        `<i class="${tone}" style="flex:${value}" title="${esc(name)}: ${fmt(value)} líneas (${pct(value / total)})"></i>`,
    )
    .join('')}</div>`;
}

function languageBars() {
  const parts = CODE.lines.languages.map((l) => [LANGS[l.key][0], l.lines, LANGS[l.key][1]]);
  return `${stack(parts, 'Líneas por lenguaje')}<ul class="cf-legend">${CODE.lines.languages
    .map(
      (l) =>
        `<li class="${LANGS[l.key][1]}"><i></i><span>${esc(LANGS[l.key][0])}</span><b>${pct(l.share, l.share < 0.1 ? 1 : 0)}</b><small>${fmt(l.lines)}</small></li>`,
    )
    .join('')}</ul>`;
}

function codeVsTests() {
  const { code, tests } = CODE.lines;
  return `${stack(
    [
      ['Código', code, 'ph1'],
      ['Tests', tests, 'ph5'],
    ],
    'Líneas de código frente a líneas de tests',
  )}<ul class="cf-legend"><li class="ph1"><i></i><span>de código</span><b>${fmt(code)}</b></li><li class="ph5"><i></i><span>de tests</span><b>${fmt(tests)}</b></li></ul>`;
}

/** The objects of the app, counted in its files. */
function objectFacts() {
  const o = CODE.objects;
  return [
    [o.components, 'componentes'],
    [o.routes, 'rutas'],
    [o.tables, 'tablas'],
    [o.policies, 'políticas RLS'],
    [o.migrations, 'migraciones'],
    [o.functions, 'Edge Functions'],
    [CODE.texts.es, 'textos × 3 idiomas'],
    [o.axeStates, 'pantallas con axe'],
  ];
}

/** What the app meets: coverage, the answer of the tutor and, only with a build, the first load. */
function qualityFacts() {
  const facts = [
    [CODE.coverage ? `${fmt(CODE.coverage.lines, 1)} %` : '—', 'cobertura de líneas'],
    [CODE.latency ?? '—', 'mediana del tutor'],
  ];
  if (CODE.bundle) facts.push([`${fmt(CODE.bundle.gzip / 1024)} kB`, 'carga inicial (gzip)']);
  return facts;
}

const factGrid = (facts) =>
  `<div class="cf-facts">${facts.map(([value, label]) => `<div><b>${typeof value === 'number' ? fmt(value) : value}</b><span>${esc(label)}</span></div>`).join('')}</div>`;

/** A box plot per type of commit, in a logarithmic axis: a big feat is a thousand times a typo. */
function commitBoxes({ width = 520 } = {}) {
  const { box, types } = CODE.commitSize;
  const rows = [{ type: 'todos', ...box }, ...types.filter((t) => t.n >= 5).slice(0, 5)];
  const [label, pad, rowH, top] = [64, 14, 26, 8];
  const decades = Math.ceil(Math.log10(box.max));
  const X = (v) => label + (Math.log10(Math.max(1, v)) / decades) * (width - label - pad);
  const height = top + rows.length * rowH + 26;
  const ticks = Array.from({ length: decades + 1 }, (_, k) => 10 ** k);
  const grid = ticks
    .map(
      (v) =>
        `<line class="grid" x1="${X(v)}" x2="${X(v)}" y1="${top}" y2="${top + rows.length * rowH}"/><text class="axis" x="${X(v)}" y="${height - 8}" text-anchor="middle">${fmt(v)}</text>`,
    )
    .join('');
  const body = rows
    .map((r, k) => {
      const cy = top + k * rowH + rowH / 2;
      const tip = `${r.type}: ${fmt(r.n)} commits · mediana ${fmt(r.median)} líneas · mitad central entre ${fmt(r.q1)} y ${fmt(r.q3)}`;
      return `<g class="${r.type === 'todos' ? 'ph3' : 'ph5'} cf-box"><title>${esc(tip)}</title><text class="axis" x="${label - 8}" y="${cy + 4}" text-anchor="end">${esc(r.type)}</text><line x1="${X(r.whiskerLow)}" x2="${X(r.whiskerHigh)}" y1="${cy}" y2="${cy}"/><rect x="${X(r.q1)}" y="${cy - 8}" width="${Math.max(2, X(r.q3) - X(r.q1))}" height="16" rx="4"/><line class="med" x1="${X(r.median)}" x2="${X(r.median)}" y1="${cy - 8}" y2="${cy + 8}"/></g>`;
    })
    .join('');
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Líneas cambiadas por commit, en un diagrama de caja por tipo de commit">${grid}${body}</svg>
  <p class="cf-note">Líneas cambiadas por commit, sin lo generado: la mediana de los ${fmt(box.n)} commits es de <b>${fmt(box.median)}</b> líneas, y la caja cubre su mitad central (${fmt(box.q1)} a ${fmt(box.q3)}).</p>`;
}

/** The tile of «Cifras»: everything the figures say about the code. */
function codeTile() {
  const { lines } = CODE;
  return `<section class="tile s12 cf-tile" style="--d:.45s"><h3>El código en cifras <small>calculado del repositorio al generar el diario, sin lo generado</small></h3>
    <div class="cf-cols">
      <div><h4>${fmt(TOTAL_TESTS)} tests <small>${fmt(MANUAL_TASKS)} tareas guiadas en el manual</small></h4>${testBars()}</div>
      <div><h4>${fmt(lines.total)} líneas <small>por lenguaje</small></h4>${languageBars()}<h4 class="sp">Código frente a tests</h4>${codeVsTests()}
        <p class="cf-note"><b>${fmt(CODE.docsWords / lines.code, 1)}</b> palabras de documentación por cada línea de código (${fmt(CODE.docsWords)} palabras en <code>docs/</code>).</p></div>
      <div><h4>Tamaño de los commits <small>líneas cambiadas</small></h4>${commitBoxes()}</div>
    </div>
    <div class="cf-cols cf-foot"><div>${factGrid(objectFacts())}</div><div>${factGrid([...qualityFacts(), [D.totals.decisions, 'decisiones'], [D.pending.total, 'pendientes anotados']])}</div></div>
  </section>`;
}
