// npm run build:vercel
// The build of both Vercel projects of the repository (7.4h3): the real app and, in the project
// with TUTORIA_DEMO=1, the public demo, built into the same folder so `vercel.json` (headers, 404,
// output directory) serves both alike.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const demo = process.env.TUTORIA_DEMO === '1';
const args = ['ng', 'build'];
if (demo) {
  args.push('--configuration', 'demo-public', '--output-path', join('dist', 'tutoria'));
}
console.log(demo ? 'Construyendo la demo pública…' : 'Construyendo la aplicación…');
// `shell` so `npx` resolves the same on macOS and on Windows (npx.cmd)
const { status } = spawnSync('npx', args, { stdio: 'inherit', shell: true });
process.exit(status ?? 1);
