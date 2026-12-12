// What the repository says about itself, calculated when the diary is generated and never written
// by hand: tests by kind, lines by language, objects of the app, the size of the commits. The pure
// functions are tested (code-stats.test.mjs); `readCodeStats` and `readCommitLog` read the
// repository, with git run without a shell (as cmd on Windows would read the % of a format).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';

import { countLines, countTests, countVitestTests } from '../metrics/repo-stats.mjs';

/** Files a tool writes: they would swell the lines of code and the size of a commit. */
const GENERATED = [
  /^supabase\/seed\.sql$/,
  /(?:^|\/)database\.types\.ts$/,
  /^src\/locale\//,
  /^public\/reactions\//,
  /^package-lock\.json$/,
  /^docs\/bitacora\/(?:eventos\.jsonl|metricas\.csv)$/,
];
export const isGenerated = (path) => GENERATED.some((pattern) => pattern.test(path));

const LANGUAGES = [
  ['ts', /\.(?:tsx?|cts)$/],
  ['html', /\.html$/],
  ['css', /\.s?css$/],
  ['sql', /\.sql$/],
  ['js', /\.[cm]?js$|\.mts$/],
];
/** The language of a file of code, or null for what is not code (docs, images, JSON…). */
export const languageOf = (path) =>
  LANGUAGES.find(([, pattern]) => pattern.test(path))?.[0] ?? null;

const TEST_FILE = /\.(?:spec|test)\.[cm]?[jt]s$|\.test\.sql$|-testing\.ts$/;
const TEST_FOLDER = /^(?:e2e|supabase\/tests)\//;
export const isTestFile = (path) => TEST_FILE.test(path) || TEST_FOLDER.test(path);

/** Lines by language (with their share) and lines of code against lines of tests. */
export function languageShares(files) {
  const byLanguage = {};
  let code = 0;
  let tests = 0;
  for (const { path, lines } of files) {
    const key = languageOf(path);
    if (!key) continue;
    byLanguage[key] = (byLanguage[key] ?? 0) + lines;
    if (isTestFile(path)) tests += lines;
    else code += lines;
  }
  const total = code + tests;
  const languages = Object.entries(byLanguage)
    .map(([key, lines]) => ({ key, lines, share: lines / total }))
    .sort((a, b) => b.lines - a.lines);
  return { languages, code, tests, total };
}

/** A guided task in a manual: its heading with an anchor, or the welcome, which has its steps inside. */
const MANUAL_TASK = /^(?:### <a id=|## <a id="bienvenida")/gm;

/** The tests a pgTAP file plans: `select plan(30)`. */
export const countPgTapTests = (sql) => Number(sql.match(/\bplan\s*\(\s*(\d+)\s*\)/i)?.[1] ?? 0);

/** `Deno.test()` and `it()` calls, with the strings and comments blanked as `countTests` does. */
export const countDenoTests = (source) => countTests(source.replace(/\bDeno\.test\b/g, 'test'));

const NAME = String.raw`(?:"[^"]+"|\w+)`;
const QUALIFIED = String.raw`(?:\w+\.)?"?(\w+)"?`;
const SQL_EVENTS = [
  [
    'createTable',
    new RegExp(String.raw`\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?${QUALIFIED}`, 'gi'),
  ],
  ['dropTable', new RegExp(String.raw`\bdrop\s+table\s+(?:if\s+exists\s+)?${QUALIFIED}`, 'gi')],
  [
    'renameTable',
    new RegExp(
      String.raw`\balter\s+table\s+(?:if\s+exists\s+)?${QUALIFIED}\s+rename\s+to\s+${QUALIFIED}`,
      'gi',
    ),
  ],
  ['createPolicy', new RegExp(String.raw`\bcreate\s+policy\s+(${NAME})\s+on\s+${QUALIFIED}`, 'gi')],
  [
    'dropPolicy',
    new RegExp(
      String.raw`\bdrop\s+policy\s+(?:if\s+exists\s+)?(${NAME})\s+on\s+${QUALIFIED}`,
      'gi',
    ),
  ],
];

/**
 * The tables and policies that exist once the migrations (in order) have run: a dropped policy or
 * table is gone, and so are the policies of a dropped table. Those of a renamed table go with it.
 */
export function countSqlObjects(migrations, kind) {
  const tables = new Set();
  const policies = new Set();
  for (const migration of migrations) {
    const sql = migration.replace(/--.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    const events = SQL_EVENTS.flatMap(([type, pattern]) =>
      [...sql.matchAll(pattern)].map((match) => ({ type, match, at: match.index })),
    ).sort((a, b) => a.at - b.at);
    for (const { type, match } of events) {
      const name = match[1].toLowerCase().replaceAll('"', '');
      const table = type.endsWith('Policy') ? match[2].toLowerCase() : name;
      if (type === 'createTable') tables.add(name);
      else if (type === 'dropTable') {
        tables.delete(name);
        for (const policy of policies)
          if (policy.endsWith(`\u0000${name}`)) policies.delete(policy);
      } else if (type === 'renameTable') {
        const newName = match[2].toLowerCase();
        tables.delete(name);
        tables.add(newName);
        for (const policy of [...policies]) {
          if (!policy.endsWith(`\u0000${name}`)) continue;
          policies.delete(policy);
          policies.add(`${policy.split('\u0000')[0]}\u0000${newName}`);
        }
      } else if (type === 'createPolicy') policies.add(`${name}\u0000${table}`);
      else policies.delete(`${name}\u0000${table}`);
    }
  }
  return (kind === 'table' ? tables : policies).size;
}

/**
 * The commits of `git log --numstat --format=@@%ad|%s`, each with its day and hour, its subject and
 * the lines it changed (added and deleted) without the generated files; a binary file adds none.
 */
export function parseCommitLog(log) {
  const commits = [];
  for (const line of log.split('\n')) {
    if (line.startsWith('@@')) {
      const bar = line.indexOf('|');
      commits.push({ stamp: line.slice(2, bar), subject: line.slice(bar + 1), lines: 0 });
      continue;
    }
    const [added, deleted, path] = line.split('\t');
    if (!path || !commits.length || isGenerated(path)) continue;
    commits.at(-1).lines += (Number(added) || 0) + (Number(deleted) || 0);
  }
  return commits;
}

/** The q-quantile of a list sorted from least to most, interpolating between neighbours. */
export function quantile(sorted, q) {
  const position = (sorted.length - 1) * q;
  const low = Math.floor(position);
  const high = Math.ceil(position);
  return sorted[low] + (sorted[high] - sorted[low]) * (position - low);
}

const WHISKER_RANGE = 1.5;
/** What a box plot draws: quartiles, whiskers (the farthest values within 1.5 × IQR) and outliers. */
export function boxStats(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = quantile(sorted, 0.25);
  const median = quantile(sorted, 0.5);
  const q3 = quantile(sorted, 0.75);
  const low = q1 - WHISKER_RANGE * (q3 - q1);
  const high = q3 + WHISKER_RANGE * (q3 - q1);
  const inside = sorted.filter((value) => value >= low && value <= high);
  return {
    n: sorted.length,
    min: sorted[0],
    q1,
    median,
    q3,
    max: sorted.at(-1),
    whiskerLow: inside[0],
    whiskerHigh: inside.at(-1),
    outliers: sorted.length - inside.length,
  };
}

/** Box of the size of the commits by conventional type: «feat(auth): …» is feat; the rest are «otros». */
export function commitTypes(commits) {
  const bySize = {};
  for (const { subject, lines } of commits) {
    const type = subject.match(/^(\w+)(?:\([^)]*\))?!?:/)?.[1] ?? 'otros';
    (bySize[type] ??= []).push(lines);
  }
  return Object.entries(bySize)
    .map(([type, sizes]) => ({ type, ...boxStats(sizes) }))
    .sort((a, b) => b.n - a.n || a.type.localeCompare(b.type));
}

/** Coverage of the unit tests, from the `json-summary` report; null without a usable report. */
export function readCoverage(json) {
  try {
    const { total } = JSON.parse(json);
    const kinds = ['lines', 'statements', 'branches', 'functions'];
    if (kinds.some((kind) => typeof total?.[kind]?.pct !== 'number')) return null;
    return Object.fromEntries(kinds.map((kind) => [kind, total[kind].pct]));
  } catch {
    return null;
  }
}

/** The «Latencia mediana» row of the elusion report, in the column the diary reads (see readElusion). */
export function elusionLatency(report, column) {
  const row = report.split('\n').find((line) => line.startsWith('| Latencia mediana'));
  return row?.split('|').slice(2, -1)[column]?.trim() || null;
}

/** What a built page loads before it starts: its styles, its preloaded chunks and its scripts. */
export function initialAssets(html) {
  const assets = [];
  for (const [tag, name] of html.matchAll(/<(link|script)\b[^>]*>/g)) {
    const href = tag.match(/\b(?:href|src)="([^"]+)"/)?.[1];
    const preloaded = /rel="(?:stylesheet|modulepreload)"/.test(tag);
    if (href && (name === 'script' || preloaded)) assets.push(href);
  }
  return assets;
}

const FIGURE_KEYS = ['coverage', 'bundle', 'unitTests', 'pgtapTests', 'scriptTests'];

/**
 * The figures that only a machine with test reports and a build can calculate, as saved in the
 * repository for the host that has neither (the published diary); empty without a usable file.
 */
export function parseFigures(json) {
  const empty = {
    coverage: null,
    bundle: null,
    unitTests: null,
    pgtapTests: null,
    scriptTests: null,
  };
  const numberOrNull = (value) => (Number.isFinite(value) ? value : null);
  try {
    const saved = JSON.parse(json);
    if (!saved || typeof saved !== 'object') return empty;
    return {
      coverage: saved.coverage && typeof saved.coverage === 'object' ? saved.coverage : null,
      bundle: saved.bundle && typeof saved.bundle === 'object' ? saved.bundle : null,
      unitTests: numberOrNull(saved.unitTests),
      pgtapTests: numberOrNull(saved.pgtapTests),
      scriptTests: numberOrNull(saved.scriptTests),
    };
  } catch {
    return empty;
  }
}

/** What this machine calculated, and for each figure it lacks, the saved one. */
export const mergeFigures = (local, saved) =>
  Object.fromEntries(FIGURE_KEYS.map((key) => [key, local[key] || saved[key] || null]));

// ---------------------------------------------------------------- reading the repository

/** Saved with the repository so the diary published without reports or a build can show them (D-171). */
const FIGURES_FILE = ['docs', 'diary', 'figures.json'];

const git = (root, args) =>
  execFileSync('git', ['-c', 'core.quotepath=off', ...args], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 1 << 28,
  });

/** Every commit with its day and hour, subject and lines changed; empty without git (an exported copy). */
export function readCommitLog(root) {
  try {
    return parseCommitLog(
      git(root, ['log', '--numstat', '--date=format:%Y-%m-%d %H', '--format=@@%ad|%s']),
    );
  } catch {
    return [];
  }
}

const tryRead = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : null);

/** The size in bytes of the first load of a build in `dist/`, or null when there is none. */
function readBundle(root) {
  const folder = join(root, 'dist', 'tutoria', 'browser');
  const html = tryRead(join(folder, 'index.html'));
  if (!html) return null;
  const files = initialAssets(html).filter((name) => existsSync(join(folder, name)));
  const sizes = files.map((name) => readFileSync(join(folder, name)));
  return {
    files: files.length,
    raw: sizes.reduce((total, bytes) => total + bytes.length, 0),
    gzip: sizes.reduce((total, bytes) => total + gzipSync(bytes).length, 0),
  };
}

/** The figures of the code, read from the repository files; `elusionColumn` is the one readElusion picks. */
export function readCodeStats(root, elusionColumn, commits) {
  const tracked = git(root, ['ls-files']).split('\n').filter(Boolean);
  const read = (path) => readFileSync(join(root, path), 'utf8');
  const sourceOf = (pattern) =>
    tracked.filter((path) => pattern.test(path) && existsSync(join(root, path)));
  const countIn = (paths, count) => paths.reduce((total, path) => total + count(read(path)), 0);

  const code = sourceOf(/./)
    .filter((path) => !isGenerated(path) && languageOf(path))
    .map((path) => ({ path, lines: countLines(read(path)) }));
  const specs = sourceOf(/^src\/.*\.spec\.ts$/);
  const unitReport = tryRead(join(root, 'coverage', 'unit-tests.json'));
  const migrations = sourceOf(/^supabase\/migrations\/.*\.sql$/).sort();
  const manualTasks = ['alumno', 'docente', 'administracion'].reduce(
    (total, profile) => total + (read(`docs/manual/${profile}.md`).match(MANUAL_TASK) ?? []).length,
    0,
  );
  const locale = (suffix) =>
    Object.keys(JSON.parse(read(`src/locale/messages${suffix}.json`)).translations).length;
  const e2eSpecs = sourceOf(/^e2e\/.*\.spec\.ts$/);
  const appSources = sourceOf(/^src\/app\/.*\.ts$/).filter((path) => !isTestFile(path));
  const elusion = tryRead(join(root, 'docs', 'elusion-report.md'));
  const functions = readdirSync(join(root, 'supabase', 'functions'), {
    withFileTypes: true,
  }).filter((entry) => entry.isDirectory() && !entry.name.startsWith('_'));
  const sizes = commits.map((commit) => commit.lines).filter(Boolean);

  const figuresPath = join(root, ...FIGURES_FILE);
  const saved = parseFigures(tryRead(figuresPath));
  const figures = mergeFigures(
    {
      // `ng test` writes the summary into the folder of the project (coverage/tutoria/).
      coverage: readCoverage(tryRead(join(root, 'coverage', 'tutoria', 'coverage-summary.json'))),
      bundle: readBundle(root),
      unitTests: unitReport ? countVitestTests(unitReport) : null,
    },
    saved,
  );
  // A machine with reports refreshes the saved figures; the author commits them with the rest.
  if (JSON.stringify(figures) !== JSON.stringify(saved)) {
    mkdirSync(dirname(figuresPath), { recursive: true });
    writeFileSync(
      figuresPath,
      `${JSON.stringify(figures, null, 2)}
`,
    );
  }

  // What `npm run db:test` and `npm run test:scripts` report, saved by hand: a loop or a plan worked
  // out in SQL writes more tests than the code shows.
  const tests = {
    unit: figures.unitTests || countIn(specs, countTests),
    e2e: countIn(
      e2eSpecs.filter((path) => !/^e2e\/(?:smoke|manual)\//.test(path)),
      countTests,
    ),
    pgtap: Math.max(
      countIn(sourceOf(/^supabase\/tests\/.*\.test\.sql$/), countPgTapTests),
      figures.pgtapTests ?? 0,
    ),
    deno: countIn(sourceOf(/^supabase\/functions\/.*\.test\.ts$/), countDenoTests),
    scripts: Math.max(
      countIn(sourceOf(/^(?:scripts|\.claude)\/.*\.test\.mjs$/), countTests),
      figures.scriptTests ?? 0,
    ),
    smoke: countIn(sourceOf(/^e2e\/smoke\/.*\.spec\.ts$/), countTests),
    manual: manualTasks,
  };

  return {
    tests,
    lines: languageShares(code),
    docsWords: sourceOf(/^docs\/.*\.md$/).reduce(
      (total, path) => total + (read(path).match(/\S+/g) ?? []).length,
      0,
    ),
    objects: {
      components: appSources.filter((path) => /@Component\(/.test(read(path))).length,
      routes: appSources
        .filter((path) => /routes\.ts$/.test(path))
        .reduce((total, path) => total + (read(path).match(/\bpath:/g) ?? []).length, 0),
      tables: countSqlObjects(migrations.map(read), 'table'),
      policies: countSqlObjects(migrations.map(read), 'policy'),
      migrations: migrations.length,
      functions: functions.length,
      axeStates: countIn(
        e2eSpecs,
        (source) => (source.match(/\bexpectNoAxeViolations\(/g) ?? []).length,
      ),
    },
    texts: { es: locale(''), en: locale('.en'), ca: locale('.ca') },
    coverage: figures.coverage,
    latency: elusion ? elusionLatency(elusion, elusionColumn) : null,
    bundle: figures.bundle,
    commitSize: {
      box: boxStats(sizes),
      types: commitTypes(commits.filter((commit) => commit.lines)),
    },
  };
}
