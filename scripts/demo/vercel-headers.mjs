// The headers `vercel.json` gives each path of the published public demo, for the static server
// of the `demo-public` build (scripts/serve-demo.mjs): with them, `npm run e2e:public` fails when
// the Content-Security-Policy blocks something the demo needs, as it did with its code runner.

/** The host of the public demo, whose conditions (`has`) of vercel.json apply. */
export const PUBLIC_DEMO_HOST = 'tutoria-demo.vercel.app';

/**
 * The headers of the routes that match `path`, the last one winning, as Vercel merges them.
 *
 * @param {{ src?: string, has?: { type: string, value: string }[], headers?: Record<string, string>, status?: number }[]} routes
 * @param {string} path Path of the request, without its query string.
 * @param {string} host
 * @returns {Record<string, string>}
 */
export function vercelHeaders(routes, path, host) {
  const headers = {};
  for (const { src, has = [], headers: added, continue: goesOn } of routes) {
    if (!goesOn || !src || !added || !new RegExp(`^${src}$`).test(path)) continue;
    if (has.every(({ type, value }) => type === 'host' && value === host)) {
      Object.assign(headers, added);
    }
  }
  return headers;
}
