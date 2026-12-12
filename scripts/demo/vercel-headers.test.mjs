import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { PUBLIC_DEMO_HOST, vercelHeaders } from './vercel-headers.mjs';

const { routes } = JSON.parse(readFileSync('vercel.json', 'utf8'));
const CSP = 'Content-Security-Policy';
const REAL_HOST = 'tutoria-aula.vercel.app';

describe('vercelHeaders', () => {
  it('gives every page the policy of the app, which evaluates no code', () => {
    for (const host of [PUBLIC_DEMO_HOST, REAL_HOST]) {
      const policy = vercelHeaders(routes, '/login', host)[CSP];
      assert.match(policy, /default-src 'self'/);
      assert.doesNotMatch(policy, /unsafe-eval/);
    }
  });

  it('lets only the worker of the public demo evaluate code, and with no network', () => {
    const policy = vercelHeaders(routes, '/worker-ABC123.js', PUBLIC_DEMO_HOST)[CSP];
    assert.equal(policy, "default-src 'none'; script-src 'self' 'unsafe-eval'");
    assert.doesNotMatch(vercelHeaders(routes, '/worker-ABC123.js', REAL_HOST)[CSP], /unsafe-eval/);
    assert.doesNotMatch(
      vercelHeaders(routes, '/main-ABC123.js', PUBLIC_DEMO_HOST)[CSP],
      /unsafe-eval/,
    );
  });

  it('always revalidates the worker of the demo, which the browser keeps with its policy', () => {
    const cacheOf = (path, host) => vercelHeaders(routes, path, host)['Cache-Control'];
    assert.match(cacheOf('/worker-ABC123.js', PUBLIC_DEMO_HOST), /must-revalidate/);
    assert.match(cacheOf('/main-ABC123.js', PUBLIC_DEMO_HOST), /immutable/);
    assert.match(cacheOf('/worker-ABC123.js', REAL_HOST), /immutable/);
  });

  it('keeps the other headers of the file', () => {
    const headers = vercelHeaders(routes, '/worker-ABC123.js', PUBLIC_DEMO_HOST);
    assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  });
});
