// The cover of the published diary (dist/diary/index.html): static HTML made from COVER in
// content.mjs, so it works without scripts and the texts are written in one place.

const esc = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const EXTERNAL = /^https?:/;

/**
 * What each entry can offer once the output exists: without `url` (and without `items`) it is
 * «coming soon», and a PDF that is not in the output is dropped. `exists` takes a path relative to
 * dist/diary/.
 */
export function resolveEntries(entries, exists) {
  const pdf = (path) => (path && exists(path) ? path : null);
  return entries.map((entry) => ({
    ...entry,
    soon: !entry.url && !entry.items,
    pdf: pdf(entry.pdf),
    items: entry.items?.map((item) => ({ ...item, pdf: pdf(item.pdf), web: item.web ?? null })),
  }));
}

const link = (href, label, cls = '') =>
  `<a${cls ? ` class="${cls}"` : ''} href="${esc(href)}"${EXTERNAL.test(href) ? ' target="_blank" rel="noopener"' : ''}>${label}${EXTERNAL.test(href) ? '<span class="sr-only"> (se abre en otra pestaña)</span>' : ''}</a>`;

const soon = (label) => `<span class="soon">${esc(label)} · próximamente</span>`;

/** A manual: its web version when it exists, and its PDF. */
function renderItem(item) {
  if (item.web)
    return `<span class="pair">${link(item.web, esc(item.label))}${item.pdf ? link(item.pdf, 'PDF', 'pdf') : ''}</span>`;
  return item.pdf ? link(item.pdf, `${esc(item.label)} <small>PDF</small>`) : soon(item.label);
}

function renderLink(entry) {
  if (entry.items)
    return `<span class="group"><span class="label">${esc(entry.label)}</span>${entry.items.map(renderItem).join('')}</span>`;
  if (entry.soon) return soon(entry.label);
  return `<span class="pair">${link(entry.url, esc(entry.label))}${entry.pdf ? link(entry.pdf, 'PDF', 'pdf') : ''}</span>`;
}

/** The body of the cover page. */
export function renderCover(cover, exists) {
  const primary = resolveEntries(cover.primary, exists);
  const links = resolveEntries(cover.links, exists);
  return `<header class="hero">
  <img src="favicon.svg" alt="La carlina, mascota de TutorIA" width="150" height="150" />
  <p class="kind">${esc(cover.kind)}</p>
  <h1>${esc(cover.title)}</h1>
  <p class="tagline">${esc(cover.tagline)}</p>
</header>
<nav class="primary" aria-label="Accesos principales">${primary.map((entry) => (entry.soon ? soon(entry.label) : link(entry.url, esc(entry.label), 'btn'))).join('')}</nav>
<nav class="more" aria-label="Más documentos">${links.map(renderLink).join('')}</nav>
<p class="meta">${cover.facts.map(esc).join('<br />')}</p>`;
}
