// Writes the web manuals into the published site (step 7.4h4d): dist/diary/manuales/<file>/index.html
// from docs/manual/<file>.md, with the screenshots next to them and the styles and script of
// scripts/manual/site. The PDF are copied by the diary, as its cover offers them.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { manualPage, WEB_MANUALS } from './web.mjs';

const IMAGE = /!\[[^\]]*\]\(([^)]+)\)/g;

/**
 * Writes the page of each manual that has its Markdown in `docs`, into `out/manuales`, and returns
 * the files of the manuals it wrote. `sharp` gives the size of each screenshot.
 */
export async function writeManualSites({ root, out, sharp }) {
  const docs = join(root, 'docs', 'manual');
  const site = join(root, 'scripts', 'manual', 'site');
  const target = join(out, 'manuales');
  const written = [];
  mkdirSync(target, { recursive: true });
  for (const name of readdirSync(site)) copyFileSync(join(site, name), join(target, name));
  // The light/dark toggle is the one of the diary, so both remember the same choice
  copyFileSync(join(root, 'scripts', 'diary', 'site', 'theme.js'), join(target, 'theme.js'));

  for (const { file } of WEB_MANUALS) {
    const source = join(docs, `${file}.md`);
    if (!existsSync(source)) continue;
    const markdown = readFileSync(source, 'utf8');
    const sizes = new Map();
    const images = join(target, 'capturas', file);
    mkdirSync(images, { recursive: true });
    for (const [, path] of markdown.matchAll(IMAGE)) {
      const { width, height } = await sharp(join(docs, path)).metadata();
      sizes.set(path, { width, height });
      copyFileSync(join(docs, path), join(images, path.split('/').pop()));
    }
    mkdirSync(join(target, file), { recursive: true });
    writeFileSync(
      join(target, file, 'index.html'),
      manualPage({ markdown, file, size: (path) => sizes.get(path) }),
    );
    written.push(file);
  }
  return written;
}
