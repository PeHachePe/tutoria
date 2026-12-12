// npm run e2e:coverage [-- <playwright options>]
//
// What part of the code of the app the e2e tests with simulated data run. A build of its own, not
// optimized and with source maps, goes to dist/e2e-coverage/, so what is published never changes;
// Chromium says what it ran in each page (scripts/e2e-coverage/collect.mjs) and the source maps take
// it back to the TypeScript. The report goes to coverage/e2e/: summary.json and report.txt, with the
// functions no e2e test runs. It is a map of gaps, with no threshold: the unit tests hold the 100 %.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
// Both come with @vitest/coverage-v8, which measures the unit tests with them
import { mergeScriptCovs } from '@bcoe/v8-coverage';
import { convert } from 'ast-v8-to-istanbul';
import { parseAst } from 'rolldown/parseAst';

import { isMeasured, mergeFile, percent, summarize } from './e2e-coverage/summary.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const BUILD = path.join(ROOT, 'dist', 'e2e-coverage', 'browser');
const RAW = path.join(ROOT, 'tmp', 'e2e-coverage');
const REPORT = path.join(ROOT, 'coverage', 'e2e');
/** How many files of raw coverage are merged at once, to keep the memory low. */
const BATCH = 40;
const require = createRequire(import.meta.url);

function run(args, env = {}) {
  return spawnSync(process.execPath, args, {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  }).status;
}

const ng = path.join(path.dirname(require.resolve('@angular/cli/package.json')), 'bin', 'ng.js');
const built = run([ng, 'build', '--configuration=demo,e2e-coverage']);
if (built !== 0) process.exit(built ?? 1);

rmSync(RAW, { recursive: true, force: true });
mkdirSync(RAW, { recursive: true });
const playwright = path.join(
  path.dirname(require.resolve('@playwright/test/package.json')),
  'cli.js',
);
const hook = pathToFileURL(path.join(import.meta.dirname, 'e2e-coverage', 'collect.mjs')).href;
const tested = run([playwright, 'test', '--project=e2e', ...process.argv.slice(2)], {
  E2E_TARGET: 'coverage',
  E2E_COVERAGE_DIR: RAW,
  NODE_OPTIONS: `${process.env['NODE_OPTIONS'] ?? ''} --import=${hook}`.trim(),
});

/** What every page ran of each script, by its path. */
const scripts = new Map();
const raw = readdirSync(RAW);
for (let first = 0; first < raw.length; first += BATCH) {
  const batch = new Map([...scripts].map(([url, script]) => [url, [script]]));
  for (const name of raw.slice(first, first + BATCH)) {
    for (const { url, functions } of JSON.parse(readFileSync(path.join(RAW, name), 'utf8'))) {
      if (!batch.has(url)) batch.set(url, []);
      batch.get(url).push({ scriptId: '0', url, functions });
    }
  }
  for (const [url, list] of batch) scripts.set(url, mergeScriptCovs(list));
}

const files = {};
for (const name of readdirSync(BUILD).filter((file) => file.endsWith('.js'))) {
  const code = readFileSync(path.join(BUILD, name), 'utf8');
  let sourceMap;
  try {
    sourceMap = JSON.parse(readFileSync(path.join(BUILD, `${name}.map`), 'utf8'));
  } catch {
    continue; // A script with no map is not of the app
  }
  // A script no page loads counts too: nothing of it was run
  const notLoaded = {
    functionName: '',
    isBlockCoverage: true,
    ranges: [{ startOffset: 0, endOffset: code.length, count: 0 }],
  };
  const url = pathToFileURL(path.join(BUILD, name)).href;
  const converted = await convert({
    code,
    sourceMap,
    ast: parseAst(code),
    coverage: { url, functions: scripts.get(`/${name}`)?.functions ?? [notLoaded] },
  });
  for (const [source, data] of Object.entries(converted)) {
    const at = source.replaceAll('\\', '/').lastIndexOf('/src/app/');
    const file = at < 0 ? '' : source.replaceAll('\\', '/').slice(at + 1);
    if (isMeasured(file)) files[file] = mergeFile(files[file], data);
  }
}

const summary = summarize(files);
const line = (name, { statements, functions }) =>
  `${name.padEnd(60)} ${String(percent(statements)).padStart(6)} % ${String(percent(functions)).padStart(6)} %`;
const report = [
  `${'Coverage of the e2e tests'.padEnd(60)} statem.   funct.`,
  line('Total', summary.total),
  '',
  ...summary.areas.map(([area, counts]) => line(area, counts)),
  '',
  ...summary.rows.flatMap((row) => [
    line(row.file, row),
    ...(row.missed.length > 0 ? [`    ${row.missed.join(', ')}`] : []),
  ]),
].join('\n');
mkdirSync(REPORT, { recursive: true });
writeFileSync(path.join(REPORT, 'summary.json'), JSON.stringify(summary, null, 2));
writeFileSync(path.join(REPORT, 'report.txt'), `${report}\n`);
console.log(
  report
    .split('\n')
    .slice(0, summary.areas.length + 3)
    .join('\n'),
);
console.log('El informe completo está en coverage/e2e/report.txt.');
process.exit(tested ?? 1);
