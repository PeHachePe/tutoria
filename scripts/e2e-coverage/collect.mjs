// Loaded by `npm run e2e:coverage` in every worker of Playwright (NODE_OPTIONS): starts the
// JavaScript coverage of Chromium in each page and saves it when the context closes. Done here and
// not in a fixture, so the specs keep importing `test` from Playwright as they are.
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';

const OUTPUT = process.env['E2E_COVERAGE_DIR'];

if (OUTPUT) {
  mkdirSync(OUTPUT, { recursive: true });
  const launch = chromium.launch.bind(chromium);
  chromium.launch = async (options) => {
    const browser = await launch(options);
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async (contextOptions) => measured(await newContext(contextOptions));
    return browser;
  };
}

/** The same context, whose pages are measured from before their first navigation. */
function measured(context) {
  const pages = new Map();
  const saved = [];
  const start = (page) => {
    if (!pages.has(page)) {
      pages.set(
        page,
        page.coverage.startJSCoverage({ resetOnNavigation: false }).catch(() => {}),
      );
      const closePage = page.close.bind(page);
      page.close = async (options) => {
        await save(page);
        return closePage(options);
      };
    }
    return pages.get(page);
  };
  const save = async (page) => {
    if (!pages.delete(page)) return;
    // A page that crashed or is already closed has nothing left to tell
    const entries = await page.coverage.stopJSCoverage().catch(() => []);
    saved.push(...entries.map(({ url, functions }) => ({ url: new URL(url).pathname, functions })));
  };

  context.on('page', start);
  const newPage = context.newPage.bind(context);
  context.newPage = async () => {
    const page = await newPage();
    await start(page);
    return page;
  };
  const close = context.close.bind(context);
  context.close = async (options) => {
    await Promise.all([...pages.keys()].map(save));
    if (saved.length > 0) {
      writeFileSync(path.join(OUTPUT, `${randomUUID()}.json`), JSON.stringify(saved));
    }
    return close(options);
  };
  return context;
}
