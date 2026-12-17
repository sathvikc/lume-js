/**
 * Splits the rendered CHANGELOG.md into releases, so the site can give it an
 * index and put the long tail of old releases on a page of its own.
 *
 * The whole file is rendered once and cut at its level-2 headings, so every
 * heading keeps the id GitHub gives it and old links to a release still land
 * on it.
 */

const RELEASE_RE = /^\[?(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?\]?(?:\s*-\s*(\d{4}-\d{2}-\d{2}))?/;

/** The groups the index shows, in order, and the page each group is on. */
export const CHANGELOG_GROUPS = [
  { key: 'current', title: '2.x releases', page: 'changelog/' },
  { key: 'prerelease', title: '2.0 pre-releases', page: 'changelog/older/' },
  { key: 'early', title: '1.x and earlier', page: 'changelog/older/' },
];

function groupOf(release) {
  if (release.major < 2) return 'early';
  return release.prerelease ? 'prerelease' : 'current';
}

/** True when a section holds nothing but its heading (an empty "Unreleased"). */
function isEmpty(sectionHtml) {
  return sectionHtml.replace(/<h2[\s\S]*?<\/h2>/, '').replace(/<hr\s*\/?>/g, '').trim() === '';
}

/**
 * @param {string} html - CHANGELOG.md rendered by renderMarkdown()
 * @param {{id: string, text: string, depth: number}[]} headings - its headings
 * @returns {{
 *   intro: string,
 *   releases: {id: string, version: string, date: string, html: string, group: string, page: string}[],
 *   other: {id: string, html: string}[],
 *   pageOf: Map<string, string>,
 * }}
 */
export function splitChangelog(html, headings) {
  const sections = headings.filter(h => h.depth === 2);
  const starts = sections.map(h => html.indexOf(`<h2 id="${h.id}">`));
  if (starts.some(i => i === -1)) throw new Error('changelog: a heading was not found in the rendered HTML');

  const releases = [];
  const other = [];
  sections.forEach((heading, i) => {
    const sectionHtml = html.slice(starts[i], i + 1 < starts.length ? starts[i + 1] : undefined);
    if (isEmpty(sectionHtml)) return;
    const match = RELEASE_RE.exec(heading.text)
      || (/^\[?unreleased\]?$/i.test(heading.text) ? [null, 'Unreleased', null, null, null, ''] : null);
    if (!match) {
      other.push({ id: heading.id, text: heading.text, html: sectionHtml });
      return;
    }
    const unreleased = match[1] === 'Unreleased';
    const release = {
      id: heading.id,
      version: unreleased ? 'Unreleased' : `${match[1]}.${match[2]}.${match[3]}${match[4] || ''}`,
      date: match[5] || '',
      major: unreleased ? Infinity : Number(match[1]),
      prerelease: Boolean(match[4]),
      html: sectionHtml,
    };
    release.group = groupOf(release);
    release.page = CHANGELOG_GROUPS.find(g => g.key === release.group).page;
    releases.push(release);
  });

  // Every heading id (h3s included) maps to the page it ended up on, so a
  // link to CHANGELOG.md#anything can point at the right page.
  const pageOf = new Map();
  const firstPage = CHANGELOG_GROUPS[0].page;
  let page = firstPage;
  for (const h of headings) {
    if (h.depth === 2) {
      const release = releases.find(r => r.id === h.id);
      page = release ? release.page : firstPage;
    }
    pageOf.set(h.id, page);
  }

  return { intro: starts.length ? html.slice(0, starts[0]) : html, releases, other, pageOf };
}
