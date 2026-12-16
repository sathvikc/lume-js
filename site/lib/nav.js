/**
 * The reading order for one docs version.
 *
 * docs/manifest.json is the source of truth: the same file drives the
 * prev/next footers GitHub readers follow (scripts/sync-docs.js), so the site
 * and the repo always present pages in the same order. Releases before the
 * manifest existed get an equivalent order derived from the folder layout.
 */

const INTRO = 'docs/README.md';

const FALLBACK_SECTIONS = [
  { title: 'Getting started', match: p => /^docs\/guides\/(installation|quick-start|core-concepts)\.md$/.test(p), order: ['installation', 'quick-start', 'core-concepts'] },
  { title: 'Guides', match: p => /^docs\/guides\/(?!README|migration|faq)[^/]+\.md$/.test(p) },
  { title: 'API — Core', match: p => p.startsWith('docs/api/core/') },
  { title: 'API — Addons', match: p => p.startsWith('docs/api/addons/') },
  { title: 'API — Handlers', match: p => p.startsWith('docs/api/handlers/') },
  { title: 'Tutorials', match: p => p.startsWith('docs/tutorials/') },
  { title: 'Design', match: p => p === 'docs/design/design-decisions.md' },
  { title: 'Reference', match: p => /^docs\/guides\/(migration|faq)\.md$/.test(p) },
];

/** 'docs/api/core/state.md' → 'api/core/state'; the docs index → ''. */
export function slugFor(file) {
  return file === INTRO ? '' : file.replace(/^docs\//, '').replace(/\.md$/, '');
}

function firstHeading(markdown) {
  const line = /^#\s+(.+)$/m.exec(markdown);
  return line ? line[1].replace(/`/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim() : null;
}

function fromManifest(manifest) {
  return manifest.sections
    .filter(section => section.docIndex !== false)
    .map(section => ({
      title: section.title,
      entries: section.entries
        .filter(entry => entry.path.startsWith('docs/'))
        .map(entry => ({ file: entry.path, title: entry.title, description: entry.description || '' })),
    }))
    .filter(section => section.entries.length);
}

function fromFolders(source, orderHint) {
  const files = source.list('docs').filter(f => f.endsWith('.md') && f !== INTRO);
  const rank = file => {
    const i = orderHint.indexOf(file);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  const used = new Set();
  return FALLBACK_SECTIONS.map(section => {
    const entries = files
      .filter(f => !used.has(f) && section.match(f))
      .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
      .map(file => {
        used.add(file);
        return { file, title: firstHeading(source.read(file)) || slugFor(file), description: '' };
      });
    return { title: section.title, entries };
  }).filter(section => section.entries.length);
}

/**
 * @param {object} source - version source (read/exists/list)
 * @param {string[]} orderHint - file order from the newest manifest, used for older releases
 * @returns {{ sections: Array<{title, entries}>, pages: Array<{file, title, description, section, slug}> }}
 */
export function buildNav(source, orderHint = []) {
  const sections = source.exists('docs/manifest.json')
    ? fromManifest(JSON.parse(source.read('docs/manifest.json')))
    : fromFolders(source, orderHint);

  const intro = { file: INTRO, title: 'Introduction', description: '' };
  sections[0].entries.unshift(intro);

  const pages = [];
  for (const section of sections) {
    for (const entry of section.entries) {
      if (!source.exists(entry.file)) continue;
      pages.push(Object.assign(entry, { section: section.title, slug: slugFor(entry.file) }));
    }
    section.entries = section.entries.filter(entry => entry.slug !== undefined);
  }
  return { sections, pages };
}

/** Flattened file order of a nav, used as the order hint for older releases. */
export function fileOrder(nav) {
  return nav.pages.map(p => p.file);
}
