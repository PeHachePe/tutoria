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

  it('keeps the other headers of the file', () => {
    const headers = vercelHeaders(routes, '/worker-ABC123.js', PUBLIC_DEMO_HOST);
    assert.match(headers['Cache-Control'], /immutable/);
    assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  });
});
