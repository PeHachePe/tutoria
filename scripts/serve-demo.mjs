// npm run serve:demo -- [port] [build]
// Serves the `demo` build (npm run build:demo) as static files, as a static host such as Vercel
// would: the e2e tests and the screenshots run against it (step 1.1e, D-025). `build` names another
// folder of dist/, such as `local` for the e2e tests against local Supabase (step 7.1a2).
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';

import { contentType, resolveFile } from './demo/resolve-file.mjs';

const DEFAULT_PORT = 4200;
const DEFAULT_BUILD = 'demo';
const build = process.argv[3] ?? DEFAULT_BUILD;
const ROOT = join(process.cwd(), 'dist', build, 'browser');

if (!existsSync(join(ROOT, 'index.html'))) {
  console.error(`No está el build ${build}: compílalo antes (para demo, «npm run build:demo»).`);
  process.exit(1);
}

const port = Number(process.argv[2] ?? DEFAULT_PORT);
const isFile = (path) => existsSync(path) && statSync(path).isFile();

createServer((request, response) => {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const file = resolveFile(ROOT, request.url ?? '/', isFile);
  if (!file) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
    return;
  }
  response.writeHead(200, { 'Content-Type': contentType(file), 'Cache-Control': 'no-cache' });
  if (request.method === 'HEAD') response.end();
  else createReadStream(file).pipe(response);
}).listen(port, () => {
  console.log(`Build ${build} en http://localhost:${port}`);
});
