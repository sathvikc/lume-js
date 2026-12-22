/**
 * The examples listed on /examples/, in the order shown.
 *
 * The build fails when a folder in examples/ is neither listed here nor in
 * UNLISTED, so a new example can't be left off the page by accident.
 */

export const EXAMPLE_GROUPS = [
  ['apps', 'Small apps'],
  ['patterns', 'Binding patterns'],
  ['performance', 'Performance'],
  ['tools', 'Plugins and debugging'],
];

export const EXAMPLES = [
  {
    slug: 'todo',
    group: 'apps',
    title: 'Todo list',
    description: 'Add, complete and filter todos. The list is kept in localStorage, and the counts are computed values.',
    uses: ['state', 'bindDom', 'effect', 'computed', 'repeat', 'persist'],
  },
  {
    slug: 'tic-tac-toe',
    group: 'apps',
    title: 'Tic-tac-toe',
    description: 'A game with a move history you can step back through. The winner is a computed value over the board.',
    uses: ['state', 'bindDom', 'effect', 'computed', 'repeat'],
  },
  {
    slug: 'template-list',
    group: 'patterns',
    title: 'Lists from a template',
    description: 'Keyed lists whose row markup is a standard template element, with data-bind on each row.',
    uses: ['state', 'bindDom', 'repeat'],
  },
  {
    slug: 'live-swap',
    group: 'patterns',
    title: 'Swapped-in HTML',
    description: 'htmx-style fragment swaps bound with bindLive(). New HTML shows the current values, and the cart count survives a header swap.',
    uses: ['state', 'effect', 'bindLive'],
  },
  {
    slug: 'form-heavy',
    group: 'apps',
    title: 'Multi-step form',
    description: 'A sign-up wizard with per-step validation, an async username check and fields that appear based on earlier answers.',
    uses: ['state', 'bindDom', 'effect'],
  },
  {
    slug: 'handler-demo',
    group: 'patterns',
    title: 'Handlers',
    description: 'Toggle visibility, classes and HTML attributes. Try the provided presets or write a handler of your own.',
    uses: ['bindDom', 'show', 'classToggle', 'boolAttr', 'ariaAttr', 'stringAttr'],
  },
  {
    slug: 'comprehensive',
    group: 'patterns',
    title: 'Counter, form and effects',
    description: 'Several small features on one page: a counter, two-way form fields, effects and a manual subscription, cleaned up together.',
    uses: ['state', 'bindDom', 'effect', 'createCleanupGroup'],
  },
  {
    slug: 'batch',
    group: 'performance',
    title: 'batch() under load',
    description: 'Thousands of stores written every frame. Turn batch() on while it runs and the effect that reads all of them drops from once per store to once per frame.',
    uses: ['state', 'effect', 'batch'],
  },
  {
    slug: 'repeat-playground',
    group: 'performance',
    title: 'repeat() reordering',
    description: 'A grid of tiles to drag, shuffle and sort, with a counter of how many DOM moves each update makes.',
    uses: ['repeat'],
  },
  {
    slug: 'plugin-demo',
    group: 'tools',
    title: 'Plugins',
    description: 'Plugins that log, validate, keep an undo history and transform values as they are written.',
    uses: ['withPlugins'],
  },
  {
    slug: 'debug-demo',
    group: 'tools',
    title: 'Debug logging',
    description: 'The debug addon logging reads, writes and notifications, with a filter that limits which keys it logs.',
    uses: ['createDebugPlugin', 'debug', 'withPlugins'],
  },
];

/** Folders in examples/ that aren't demos. repeat-test is an end-to-end test fixture. */
export const UNLISTED = ['repeat-test'];
