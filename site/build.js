#!/usr/bin/env node
/**
 * Builds the documentation site into site/dist/.
 *
 *   node site/build.js [--base /lume-js/] [--out site/dist] [--docs docs]
 *
 * Inputs, all from this repository:
 *   docs/**.md + docs/manifest.json  the pages and their reading order
 *   git tags v*                      the docs of each released version
 *   CHANGELOG.md                     /changelog/
 *   docs/metrics.json                sizes and browser support on the home page
 *   dist/                            the library build the pages run on
 *   examples/                        /examples/<name>/
 *
 * Run `npm run build` first: the site uses the library from dist/, so it
 * always runs the code its docs describe.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { transformSync } from 'esbuild';

import { renderMarkdown } from './lib/markdown.js';
import { collectVersions } from './lib/versions.js';
import { buildNav, fileOrder } from './lib/nav.js';
import { moduleGraph } from './lib/modules.js';
import { splitChangelog, CHANGELOG_GROUPS } from './lib/changelog.js';
import { escape, textOf } from './lib/html.js';
import { layout, importMap, THEME_BOOT } from './templates/layout.js';
import { REPO } from './templates/components.js';
import { docsPage, homePage, changelogPage, versionsPage, notFoundPage, redirectPage } from './templates/pages.js';
import { EXAMPLES, UNLISTED } from './examples.js';
import { examplesPage } from './templates/examples.js';
import { standaloneExample } from './lib/example-source.js';

const SITE_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SITE_DIR, '..');
const SITE_URL = 'https://sathvikc.github.io/lume-js/';

// ── Options ────────────────────────────────────────────────────────────────

function option(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
}

const BASE = option('base', '/lume-js/').replace(/\/?$/, '/');
const OUT = path.resolve(ROOT, option('out', 'site/dist'));
// Where the working tree's docs are read from (repository-relative).
const DOCS_DIR = option('docs', 'docs');

// ── Helpers ────────────────────────────────────────────────────────────────

function git(...args) {
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim();
}

function write(rel, content) {
  const file = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, String(content));
}

function copyDir(from, to, filter = () => true) {
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dest = path.join(to, entry.name);
    if (!filter(src, entry)) continue;
    if (entry.isDirectory()) copyDir(src, dest, filter);
    else {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(src, dest);
    }
  }
}

/**
 * Minifies the site's stylesheets and scripts in place, and its copy of the
 * library. Pages show the demo's source from site/client, so minifying the
 * served copy changes only what the browser downloads.
 */
function minifyDir(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { minifyDir(file); continue; }
    const loader = { '.css': 'css', '.js': 'js', '.mjs': 'js' }[path.extname(file)];
    if (!loader) continue;
    const { code } = transformSync(fs.readFileSync(file, 'utf8'), { loader, minify: true, format: loader === 'js' ? 'esm' : undefined, legalComments: 'none' });
    fs.writeFileSync(file, code);
  }
}

function readJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
}

/** First paragraph of rendered HTML as plain text, for meta descriptions. */
function summary(htmlText) {
  const match = /<p>([\s\S]*?)<\/p>/.exec(htmlText);
  if (!match) return '';
  const text = textOf(match[1]).replace(/\s+/g, ' ');
  return text.length > 160 ? `${text.slice(0, 157).replace(/\s+\S*$/, '')}…` : text;
}

// ── Inputs ─────────────────────────────────────────────────────────────────

if (!fs.existsSync(path.join(ROOT, 'dist/index.mjs'))) {
  console.error('site: dist/index.mjs is missing. Run `npm run build` first.');
  process.exit(1);
}

const pkg = readJson('package.json');
const buildInfo = {
  commit: git('rev-parse', 'HEAD'),
  date: git('log', '-1', '--format=%cs'),
};

const versions = collectVersions(ROOT, pkg.version, { docsDir: DOCS_DIR });

// The home page presents the latest release, so its size table comes from
// that release's docs/metrics.json, not from the working tree.
const latestRelease = versions.find(v => v.kind === 'latest');
const metrics = latestRelease.source.exists('docs/metrics.json')
  ? JSON.parse(latestRelease.source.read('docs/metrics.json'))
  : readJson(`${DOCS_DIR}/metrics.json`);
const latest = versions.find(v => v.kind === 'latest');
for (const v of versions) {
  v.date = v.kind === 'next' ? '' : git('log', '-1', '--format=%cs', v.ref);
}

// Navigation for every version. The working tree's order is the hint for
// releases that predate docs/manifest.json.
const worktree = versions[0];
const hintNav = buildNav(worktree.source);
for (const v of versions) {
  v.nav = v === worktree ? hintNav : buildNav(v.source, fileOrder(hintNav));
  v.byFile = new Map(v.nav.pages.map(p => [p.file, p]));
}

const pageUrl = (version, file) => {
  const page = version.byFile.get(file);
  return `${BASE}${version.prefix}${page.slug ? `${page.slug}/` : ''}`;
};

const exampleSlugs = new Set(EXAMPLES.map(e => e.slug));

// Which changelog page holds each heading of CHANGELOG.md; filled in when the
// changelog is built, before any docs page links to it.
const changelogPageOf = new Map();

// ── Link rewriting ─────────────────────────────────────────────────────────

/**
 * Markdown links are written for GitHub (relative paths to .md files).
 * On the site they point at the matching page of the same docs version;
 * anything that isn't a docs page goes to the file on GitHub at the
 * version's tag, so a link never lands on a newer or older file.
 */
function linkResolver(version, fromFile) {
  return href => {
    if (!href || /^([a-z][a-z0-9+.-]*:|#|\/\/)/i.test(href)) return href;
    const [target, hash = ''] = href.split('#');
    const anchor = hash ? `#${hash}` : '';
    if (!target) return anchor;

    const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), target));
    if (version.byFile.has(resolved)) return pageUrl(version, resolved) + anchor;
    if (resolved === 'CHANGELOG.md') return `${BASE}${changelogPageOf.get(hash) || 'changelog/'}${anchor}`;

    const example = /^examples\/([^/]+)\/?$/.exec(resolved);
    if (example && exampleSlugs.has(example[1])) return `${BASE}examples/${example[1]}/`;

    const kind = target.endsWith('/') || !path.posix.extname(resolved) ? 'tree' : 'blob';
    return `${REPO}/${kind}/${version.ref}/${resolved}${anchor}`;
  };
}

// ── Page writer ────────────────────────────────────────────────────────────

// Each page preloads every module its scripts import (see lib/modules.js).
const preloads = new Map();
function preloadFor(modules = []) {
  const key = modules.join(' ');
  if (!preloads.has(key)) {
    const imports = JSON.parse(importMap(BASE)).imports;
    preloads.set(key, moduleGraph([`${BASE}assets/client/main.js`, ...modules], { base: BASE, outDir: OUT, imports }));
  }
  return preloads.get(key);
}

function page(rel, { title, description, section, version = latest, versionOptions = docsRootOptions(), body, modules, noindex, bodyClass }) {
  const pathUnderBase = rel.replace(/index\.html$/, '');
  write(rel, layout({
    base: BASE,
    title,
    description,
    path: pathUnderBase,
    section,
    searchIndex: `${BASE}${version.prefix}search.json`,
    versionOptions,
    latest,
    buildInfo,
    body,
    modules,
    preload: preloadFor(modules),
    noindex,
    bodyClass,
  }));
}

function versionLabel(v) {
  if (v.kind === 'next') return 'main (unreleased)';
  if (v.kind === 'latest') return `${v.version} (latest)`;
  return v.version;
}

// Short labels for the header's version select, where space is tight. The
// banner on every page that isn't the latest release says what it is.
function versionShortLabel(v) {
  return v.kind === 'next' ? 'main' : `v${v.version}`;
}

// Outside the docs, each version leads to that version's first page.
function docsRootOptions() {
  return versions.map(v => ({ label: versionShortLabel(v), url: `${BASE}${v.prefix}`, selected: v === latest }));
}

// ── Build ──────────────────────────────────────────────────────────────────

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// Static files, styles, client code and the library itself.
copyDir(path.join(SITE_DIR, 'static'), OUT);
copyDir(path.join(SITE_DIR, 'styles'), path.join(OUT, 'assets'));
copyDir(path.join(SITE_DIR, 'client'), path.join(OUT, 'assets/client'));
minifyDir(path.join(OUT, 'assets'));
// The library's ES modules, minified in place. The source maps are left out
// because they would no longer match.
copyDir(path.join(ROOT, 'dist'), path.join(OUT, 'vendor/lume-js'), src => /\.mjs$/.test(src) && !/\.min\.mjs/.test(src));
minifyDir(path.join(OUT, 'vendor/lume-js'));
for (const file of ['llms.txt', 'llms-full.txt']) {
  fs.copyFileSync(path.join(ROOT, file), path.join(OUT, file));
}

const sitemap = [`${SITE_URL}`, `${SITE_URL}examples/`, `${SITE_URL}changelog/`, `${SITE_URL}versions/`];
let docsPages = 0;

// Changelog, from the working tree (it lists every release, newest first).
// 2.x releases are on /changelog/, older ones on /changelog/older/, and both
// pages have an index of every release.
{
  const rendered = renderMarkdown(fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8'), {
    resolveLink: linkResolver(worktree, 'CHANGELOG.md'),
  });
  const changelog = splitChangelog(rendered.html, rendered.headings);
  for (const [id, rel] of changelog.pageOf) changelogPageOf.set(id, rel);
  const groups = CHANGELOG_GROUPS.map(g => ({
    ...g,
    releases: changelog.releases.filter(r => r.group === g.key).map(r => ({ ...r, url: `${BASE}${r.page}#${r.id}` })),
  })).filter(g => g.releases.length);
  const pages = [...new Set(groups.map(g => g.page))];
  pages.forEach((rel, i) => {
    const onPage = groups.filter(g => g.page === rel);
    const first = i === 0;
    const neighbour = j => pages[j] && { url: `${BASE}${pages[j]}`, title: j === 0 ? 'Changelog' : 'Older releases' };
    page(`${rel}index.html`, {
      title: first ? 'Changelog · Lume.js' : 'Older releases · Changelog · Lume.js',
      description: first
        ? 'Every Lume.js release and what changed in it.'
        : `What changed in each Lume.js release before 2.0.0: ${onPage.map(g => g.title).join(', ')}.`,
      section: 'changelog',
      body: changelogPage({
        intro: first ? changelog.intro : null,
        title: first ? null : 'Older releases',
        groups,
        sections: onPage.flatMap(g => g.releases.map(r => r.html)).concat(first ? changelog.other.map(o => o.html) : []),
        prev: neighbour(i - 1),
        next: neighbour(i + 1),
        firstUrl: `${BASE}${pages[0]}`,
      }),
    });
  });
  sitemap.push(...pages.slice(1).map(rel => `${SITE_URL}${rel}`));
}

for (const version of versions) {
  const searchIndex = [];
  const pages = version.nav.pages;

  pages.forEach((entry, i) => {
    const { html: article, title, headings } = renderMarkdown(version.source.read(entry.file), {
      resolveLink: linkResolver(version, entry.file),
    });
    const pageTitle = title || entry.title;
    const url = pageUrl(version, entry.file);

    const versionOptions = versions.map(v => ({
      label: versionShortLabel(v),
      url: v.byFile.has(entry.file) ? pageUrl(v, entry.file) : `${BASE}${v.prefix}`,
      selected: v === version,
    }));
    const neighbour = p => p && { url: pageUrl(version, p.file), title: p.title };
    const latestUrl = latest.byFile.has(entry.file) ? pageUrl(latest, entry.file) : `${BASE}docs/`;
    const sourceLink = version.ref === 'main'
      ? { href: `${REPO}/blob/main/${entry.file}`, label: 'Edit this page on GitHub' }
      : { href: `${REPO}/blob/${version.ref}/${entry.file}`, label: `View this page's source at ${version.ref}` };

    page(url.slice(BASE.length) + 'index.html', {
      title: version.kind === 'latest' ? `${pageTitle} · Lume.js` : `${pageTitle} · Lume.js ${versionLabel(version)}`,
      description: entry.description || summary(article) || `${pageTitle}, from the Lume.js documentation.`,
      section: 'docs',
      version,
      noindex: version.kind !== 'latest',
      versionOptions,
      body: docsPage({
        article,
        headings,
        nav: version.nav,
        page: entry,
        pageUrl: e => pageUrl(version, e.file),
        version,
        latest,
        latestUrl,
        prev: neighbour(pages[i - 1]),
        next: neighbour(pages[i + 1]),
        sourceLink,
      }),
    });

    searchIndex.push({
      url,
      title: pageTitle,
      section: entry.section,
      headings: headings.map(h => [h.text, h.id]),
    });
    if (version.kind === 'latest') sitemap.push(`${SITE_URL}${url.slice(BASE.length)}`);
    docsPages++;
  });

  write(`${version.prefix}search.json`, JSON.stringify(searchIndex));
}

// Home page. The demo's markup and script are shown exactly as they run.
const demo = {
  markup: fs.readFileSync(path.join(SITE_DIR, 'client/demo/hello-counter.html'), 'utf8'),
  script: fs.readFileSync(path.join(SITE_DIR, 'client/demo/hello-counter.js'), 'utf8'),
};
// The Node example is shown, not run on the page.
const nodeDemo = fs.readFileSync(path.join(SITE_DIR, 'snippets/node-progress.js'), 'utf8');
// The home page's two buttons: the quick start and the first tutorial, or the
// docs' first pages when the latest release has neither.
const firstPage = (files, fallback) => {
  const file = files.find(f => latest.byFile.has(f));
  const entry = file ? latest.byFile.get(file) : fallback;
  return { url: pageUrl(latest, entry.file), title: entry.title };
};
const primary = { ...firstPage(['docs/guides/quick-start.md'], latest.nav.pages[1]), title: 'Get started' };
const secondary = firstPage(['docs/tutorials/build-todo-app.md'], latest.nav.pages[0]);
const outsideGuide = latest.byFile.has('docs/guides/universal-core.md')
  ? pageUrl(latest, 'docs/guides/universal-core.md') : null;
page('index.html', {
  title: 'Lume.js: reactive state for plain HTML',
  description: 'Lume.js binds a JavaScript object to HTML through data-* attributes. No template language, no build step.',
  section: 'home',
  body: homePage({ latest, metrics, demo, nodeDemo, outsideGuide, primary, secondary }),
  modules: [`${BASE}assets/client/tabs.js`, `${BASE}assets/client/demo/hello-counter.js`, `${BASE}assets/client/legacy-links.js`],
  bodyClass: 'home-page',
});

page('versions/index.html', {
  title: 'Documentation versions · Lume.js',
  description: 'Lume.js documentation for each release.',
  section: 'docs',
  body: versionsPage({ versions, pageUrlFor: v => `${BASE}${v.prefix}` }),
});

// Example pages share a stylesheet and run their original modules against the
// site's library. A separate plain-text file gives readers standalone HTML.
const exampleRoot = path.join(ROOT, 'examples');
const exampleDirs = fs.readdirSync(exampleRoot, { withFileTypes: true })
  .filter(e => e.isDirectory()).map(e => e.name);
const unknown = exampleDirs.filter(d => !exampleSlugs.has(d) && !UNLISTED.includes(d));
if (unknown.length) {
  console.error(`site: examples/${unknown.join(', examples/')} not listed in site/examples.js. Add it to EXAMPLES or UNLISTED.`);
  process.exit(1);
}
const exampleCss = fs.readFileSync(path.join(exampleRoot, 'examples.css'), 'utf8');
write('examples/examples.css', exampleCss);
const exampleImports = `<script type="importmap">${importMap(BASE)}</script>`;
for (const { slug, description } of EXAMPLES) {
  const from = path.join(exampleRoot, slug);
  const directory = `examples/${slug}/`;
  copyDir(from, path.join(OUT, directory), src => !src.endsWith('README.md'));
  const source = fs.readFileSync(path.join(from, 'index.html'), 'utf8');
  const script = fs.readFileSync(path.join(from, 'main.js'), 'utf8');
  if (!/<head>/i.test(source) || !/<body>/i.test(source)) throw new Error(`${directory}index.html needs a <head> and <body>`);
  const meta = /<meta name="description"/i.test(source) ? '' : `\n  <meta name="description" content="${escape(description)}">`;
  // Without an icon link the browser requests the domain's favicon.
  const icon = /<link[^>]+rel="icon"/i.test(source) ? '' : `\n  <link rel="icon" href="${BASE}favicon.svg" type="image/svg+xml">`;
  const nav = `<nav class="example-nav" aria-label="Example">
    <div class="example-nav-inner">
      <a class="example-back" href="../">← All examples</a>
      <div class="example-links">
        <a href="./source.txt">View source</a>
        <a href="./source.txt" download="${slug}.html">Download HTML</a>
      </div>
    </div>
  </nav>`;
  write(`${directory}index.html`, source
    .replace(/<head>/i, () => `<head>\n  ${exampleImports}\n  <script>${THEME_BOOT}</script>${meta}${icon}`)
    .replace(/<body>/i, () => `<body>\n  ${nav}`));
  // A BOM keeps browsers from guessing a legacy encoding when a static host
  // serves the plain-text copy without a charset.
  write(`${directory}source.txt`, '\uFEFF' + standaloneExample({
    html: source,
    script,
    css: exampleCss,
    version: latest.version,
    siteUrl: SITE_URL,
  }));
  sitemap.push(`${SITE_URL}${directory}`);
}
page('examples/index.html', {
  title: 'Examples · Lume.js',
  description: 'Runnable Lume.js examples: a todo list, a game, forms, lists, handlers and plugins.',
  section: 'examples',
  body: examplesPage({ directory: `${BASE}examples/`, sourceFor: slug => `${BASE}examples/${slug}/source.txt` }),
});

// Not found page. GitHub Pages serves it for any unknown path.
page('404.html', {
  title: 'Page not found · Lume.js',
  description: 'There is no page at this address.',
  section: null,
  body: notFoundPage({ base: BASE }),
  modules: [`${BASE}assets/client/legacy-links.js`],
  noindex: true,
});

// Addresses the previous site used: /docs/<old-slug> and /compare.
const OLD_SLUGS = {
  introduction: 'docs/README.md',
  installation: 'docs/guides/installation.md',
  'quick-start': 'docs/guides/quick-start.md',
  'core-concepts': 'docs/guides/core-concepts.md',
  reactivity: 'docs/guides/reactivity.md',
  'universal-core': 'docs/guides/universal-core.md',
  'choosing-reactive-primitives': 'docs/guides/choosing-reactive-primitives.md',
  handlers: 'docs/guides/handlers.md',
  'two-way-binding': 'docs/guides/two-way-binding.md',
  lists: 'docs/guides/lists.md',
  forms: 'docs/guides/forms.md',
  routing: 'docs/guides/routing.md',
  animations: 'docs/guides/animations.md',
  testing: 'docs/guides/testing.md',
  performance: 'docs/guides/performance.md',
  'cleanup-and-dispose': 'docs/guides/cleanup-and-dispose.md',
  'ssr-hydration': 'docs/guides/ssr-hydration.md',
  'api-state': 'docs/api/core/state.md',
  'api-bindDom': 'docs/api/core/bindDom.md',
  'api-effect': 'docs/api/core/effect.md',
  'api-batch': 'docs/api/core/batch.md',
  'api-watch': 'docs/api/addons/watch.md',
  'api-computed': 'docs/api/addons/computed.md',
  'api-repeat': 'docs/api/addons/repeat.md',
  'api-persist': 'docs/api/addons/persist.md',
  'api-cleanupGroup': 'docs/api/addons/createCleanupGroup.md',
  'api-hydrateState': 'docs/api/addons/hydrateState.md',
  'api-debug': 'docs/api/addons/debug.md',
  'api-plugins': 'docs/api/addons/withPlugins.md',
  'api-isReactive': 'docs/api/addons/isReactive.md',
  'api-handlers': 'docs/api/core/handlers.md',
  'api-show': 'docs/api/handlers/show.md',
  'api-className': 'docs/api/handlers/className.md',
  'api-boolAttr': 'docs/api/handlers/boolAttr.md',
  'api-ariaAttr': 'docs/api/handlers/ariaAttr.md',
  'api-classToggle': 'docs/api/handlers/classToggle.md',
  'api-stringAttr': 'docs/api/handlers/stringAttr.md',
  'api-on': 'docs/api/handlers/on.md',
  'api-htmlAttrs': 'docs/api/handlers/htmlAttrs.md',
  'tutorial-todo': 'docs/tutorials/build-todo-app.md',
  'tutorial-tic-tac-toe': 'docs/tutorials/build-tic-tac-toe.md',
  'tutorial-arrays': 'docs/tutorials/working-with-arrays.md',
  migration: 'docs/guides/migration.md',
  faq: 'docs/guides/faq.md',
  'design-decisions': 'docs/design/design-decisions.md',
};
// The old comparison page maps to "When it fits" in the introduction, once
// the published docs have that section.
const fitsSection = /^## When it fits$/m.test(latest.source.read('docs/README.md'));
const redirects = { compare: fitsSection ? `${pageUrl(latest, 'docs/README.md')}#when-it-fits` : `${BASE}` };
for (const [slug, file] of Object.entries(OLD_SLUGS)) {
  redirects[`docs/${slug}`] = latest.byFile.has(file) ? pageUrl(latest, file) : `${BASE}docs/`;
}
for (const [from, to] of Object.entries(redirects)) {
  if (fs.existsSync(path.join(OUT, from, 'index.html'))) throw new Error(`site: redirect ${from} would replace a page`);
  write(`${from}/index.html`, redirectPage(to));
}
write('legacy-redirects.json', JSON.stringify(redirects));

write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemap.map(loc => `  <url><loc>${loc}</loc></url>`).join('\n')}
</urlset>
`);
write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}sitemap.xml\n`);
write('.nojekyll', '');

console.log(`site: ${docsPages} docs pages across ${versions.length} versions (${versions.map(versionLabel).join(', ')}), ${EXAMPLES.length} examples → ${path.relative(ROOT, OUT)}/ (base ${BASE})`);
