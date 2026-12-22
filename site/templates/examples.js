import { EXAMPLE_GROUPS, EXAMPLES } from '../examples.js';
import { html } from '../lib/html.js';

export function examplesPage({ directory, sourceFor }) {
  return html`
<main id="main" class="page examples-catalog">
  <h1>Examples</h1>
  <p class="lede">Read the source or download any demo as a single HTML file you can run in your browser.</p>
  ${EXAMPLE_GROUPS.map(([group, title]) => html`
  <section class="example-group" aria-labelledby="examples-${group}">
    <h2 id="examples-${group}">${title}</h2>
    <ul class="example-list" role="list">
      ${EXAMPLES.filter(ex => ex.group === group).map(ex => html`
      <li>
        <div class="example-description">
          <h3>${ex.title}</h3>
          <p>${ex.description}</p>
          <p class="example-uses">${ex.uses.map((name, i) => html`${i ? ', ' : ''}<code>${name}</code>`)}</p>
        </div>
        <div class="example-actions">
          <a class="button" href="${directory}${ex.slug}/" aria-label="Run demo: ${ex.title}">Run demo</a>
          <a class="example-source" href="${sourceFor(ex.slug)}" aria-label="View source: ${ex.title}">Source</a>
        </div>
      </li>`)}
    </ul>
  </section>`)}
</main>`;
}
