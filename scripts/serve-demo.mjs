// npm run serve:demo -- [port] [build]
// Serves the `demo` build (npm run build:demo) as static files, as a static host such as Vercel
// would: the e2e tests and the screenshots run against it (step 1.1e, D-025). `build` names another
// folder of dist/, such as `local` for the e2e tests against local Supabase (step 7.1a2).
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';

import { contentType, resolveFile } from './demo/resolve-file.mjs';
import { PUBLIC_DEMO_HOST, vercelHeaders } from './demo/vercel-headers.mjs';

const DEFAULT_PORT = 4200;
const DEFAULT_BUILD = 'demo';
const PUBLIC_BUILD = 'demo-public';
const build = process.argv[3] ?? DEFAULT_BUILD;
const ROOT = join(process.cwd(), 'dist', build, 'browser');

if (!existsSync(join(ROOT, 'index.html'))) {
  console.error(`No está el build ${build}: compílalo antes (para demo, «npm run build:demo»).`);
  process.exit(1);
}

// Only the public demo goes with the headers of Vercel: its tests check it as it is published
const routes = build === PUBLIC_BUILD ? JSON.parse(readFileSync('vercel.json', 'utf8')).routes : [];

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
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  response.writeHead(200, {
    ...vercelHeaders(routes, pathname, PUBLIC_DEMO_HOST),
    'Content-Type': contentType(file),
    'Cache-Control': 'no-cache',
  });
  if (request.method === 'HEAD') response.end();
  else createReadStream(file).pipe(response);
}).listen(port, () => {
  console.log(`Build ${build} en http://localhost:${port}`);
});
