# AGENTS.md: how to work on Lume.js

Instructions for every coding agent and human changing this repository. This is the only copy: `CLAUDE.md` just imports it, so edit this file. For using Lume.js in an application, read `AGENT_GUIDE.md` instead.

## What this is

Lume.js is a reactive state library built on web standards: plain JavaScript `Proxy` state plus `data-*` attributes in valid HTML. No custom syntax, no build step, no virtual DOM, no runtime dependencies. The product is trust in a tiny core. The kernel (`lume-js/state`) is <!-- lume:size-state -->1.44<!-- /lume:size-state --> KB gzipped and runs without a DOM, `lume-js` adds DOM binding for <!-- lume:size-index -->2.98<!-- /lume:size-index --> KB, and everything else is opt-in through `lume-js/addons` and `lume-js/handlers`.

Before designing a change, read:

1. `docs/design/design-decisions.md`: ratified decisions. If your change contradicts an entry, the entry wins until it is amended.
2. `docs/design/VISION.md`: direction, roadmap and open problems.
3. `docs/ARCHITECTURE.md`: how the code works, module by module.

## Commands

```bash
npm ci                        # install
npm run validate              # build, size, complexity, lint, types, coverage, docs check
npm run test:e2e              # build, then Chromium smoke tests (first run: npx playwright install chromium)

npx vitest run tests/core/state.test.js   # one test file
npm run docs:sync             # refresh generated numbers, nav and llms files
npm run dev                   # serve examples/
npm run preview:site          # build the docs site and serve it on localhost:4173
npm run bench:compare -- --base <main dist> --head dist   # time two builds against each other
```

CI uses Node 22. On Node 26 the built-in `localStorage` breaks the `persist()` tests, so run `NODE_OPTIONS=--no-experimental-webstorage npm run validate`.

## Hard constraints

- Standards only. No syntax beyond `data-*` attributes, no expressions in attributes (state keys and paths only), and no build step for users.
- Explicit over magic. No hidden behavior and no auto-registration.
- No import side effects. `package.json` declares `"sideEffects": false`, so module top levels must be pure.
- Dependency directions. `core/state.js` imports only `batch.js`, `brand.js` and `utils/log.js`. Addons import core and `utils/log.js`, never another addon. Handlers import only `utils/log.js` or other files in `handlers/`.
- Browser floor: Chrome 80, Edge 80, Firefox 74, Safari 13.1. `src/` ships untranspiled, so use nothing newer than ES2020: no `Object.hasOwn`, `.at()`, `??=`, `||=`, `&&=`, `structuredClone` or `replaceAll`. Tests don't prove the floor (unit tests use jsdom, browser tests use current Chromium), so check MDN.
- Render with `textContent`, never `innerHTML`. This is the XSS defense.
- Source is plain JavaScript with handwritten `.d.ts` files. Update the matching `.d.ts` in the same commit as a signature change.

## Don't touch without being asked

- The package version.
- `dist/`, `coverage/`, `site/dist/`, `llms.txt` and `llms-full.txt`: all generated.
- The design and client code in `site/`. It renders the markdown in `docs/`.
- Size budgets in `scripts/check-size.js`. If you need a bigger budget, the design is probably wrong.
- Past entries in `design-decisions.md`. Amend with a dated block, never rewrite.
- Pull requests, releases and other branches: don't create, merge or push to them.

## Directory map

```
src/core/           state.js (the kernel), batch.js, brand.js, effect.js, bindDom.js
src/addons/         computed, watch, repeat, bindLive, persist, hydrateState, cleanupGroup, withPlugins, debug
src/handlers/       show, className, classToggle, boolAttr, ariaAttr, stringAttr, on, presets, htmlAttrs
src/utils/log.js    logError, logWarn
src/state.js        `lume-js/state` entry     src/index.js  `lume-js` entry     src/all.js  script-tag build
tests/              vitest + jsdom, mirrors src/
e2e/                Playwright tests over examples/ and e2e/fixtures/
examples/           demos; 'lume-js' resolves to src/ through vite
docs/               api/ (one page per export), guides/, tutorials/, design/
scripts/            build, size, complexity, benchmark and docs tooling
site/               docs-site generator
```

## How it works

`state(obj)` wraps a plain object in a `Proxy`. A write that changes a value (by `Object.is`) is queued and delivered in one microtask per store. A read notifies the active read observers. Those exist only while `effect()` runs its function inside `withReadObserver`, so `state.js` never needs to know about effects. `batch(fn)` replaces the microtasks with one synchronous flush at the end and runs each effect once across stores. `bindDom(root, store)` finds elements by one selector, subscribes to every step of each attribute's path, and writes input back through a single delegated `input` listener on the root.

Behavior that is easy to get wrong:

- Nested objects are reactive only if wrapped in `state()` themselves.
- Paths are followed, elements are not. Replacing `user` re-links `data-bind="user.name"`, but `bindDom` never binds elements added later. `bindLive` does.
- An effect that reads two stores runs once per store that changed, unless the writes are in `batch()`.
- Effects don't track `computed().value`, because it isn't a store key.
- `$subscribe` calls back immediately with the current value, then on changes.
- Keys starting with `$` are not tracked. Writes to `__proto__`, `constructor` and `prototype` are dropped with a warning.
- A key takes at most 1000 subscribers. Past that, subscribing logs an error and does nothing.
- A flush stops after 100 passes and logs an error. The count carries over when one store's flush schedules another's.

## What each change needs

| Change | Tests | `.d.ts` | `docs/api/` | CHANGELOG | Decision entry | Example | README |
|---|---|---|---|---|---|---|---|
| New public API | yes | yes | new page, linked from `docs/README.md` | yes | yes | if better seen than read | tables and links |
| Behavior change | yes | if the signature moved | update | yes | yes, new or amended | no | if user-facing |
| Bug fix that restores documented behavior | regression test | rarely | only if it described the bug | yes | only if the decision was wrong | no | no |
| Security hardening | yes | rarely | `@security` notes | yes | short note | no | no |
| Refactor | existing ones pass | no | no | optional | no | no | no |
| Docs only | no | no | n/a | optional | only if a decision changes | no | n/a |
| Build, CI, tooling | if testable | no | no | if users notice | no | no | if sizes or badges change |

If a user could observe the difference, it needs a CHANGELOG entry, and a decision entry when the reason isn't recorded yet. Most commits need no decision entry.

- Decision entries have four parts: Decision, Reasoning, Alternatives considered, Tradeoff. The reasoning is the point.
- Examples live in `examples/<slug>/` as `index.html` and `main.js`, with an entry in `site/examples.js`. The page links `../examples.css` and loads `./main.js` as its only script, because the site build inlines both.
- Update `AGENT_GUIDE.md` when public API or recommended usage changes, and the guides when a workflow changes. Stale docs count as bugs.
- Never type a version, size, budget or test count into a managed file. Put it in a `<!-- lume:… -->` marker and run `npm run docs:sync`. Run it after changing `README.md`, `AGENT_GUIDE.md` or `docs/` too.

## Quality gates

`npm run validate` and `npm run test:e2e` must both pass before every commit. `validate` doesn't include the browser tests.

- Coverage is 100% for statements, branches, functions and lines. Write tests with the feature. Use `/* v8 ignore */` only for unreachable guards, with the reason in the comment.
- Cognitive complexity is at most 15 and cyclomatic complexity at most 10 per function. Maintainability is at least 50 per file. If one fails, simplify or extract a module instead of suppressing the rule.
- Gzip budgets:

| File | Limit |
|---|---|
| `state.min.mjs` | <!-- lume:budget-state -->1.75<!-- /lume:budget-state --> KB |
| `index.min.mjs` | <!-- lume:budget-index -->3.00<!-- /lume:budget-index --> KB |
| `handlers.min.mjs` | <!-- lume:budget-handlers -->2.00<!-- /lume:budget-handlers --> KB |
| `addons.min.mjs` | <!-- lume:budget-addons -->6.00<!-- /lume:budget-addons --> KB |
| `lume.global.js` | <!-- lume:budget-global -->8.75<!-- /lume:budget-global --> KB |

## Writing

Never hard-wrap prose in markdown, commit bodies or PR descriptions. One paragraph or list item is one line, however long. Break lines only for real structure: paragraphs, list items, headings, tables and code.

## Writing CHANGELOG entries

The reader is a user deciding whether to upgrade. Say what changed, whether it affects them and what to do. How it works and how it was found belong in the PR.

1. One line per entry, about 25 words: a bold lead naming the change, one sentence on what it means for users, then the PR link. `npm run changelog:check` fails above 40 words.
2. A behavior change gets an indented `Migration:` line saying what to change in user code, unless nothing needs changing. Breaking changes go under Changed or Removed, start with `Breaking:` and always have one.
3. At most one headline number, such as "about 10x faster writes". No measurement method.
4. Sections in this order: Added, Changed, Deprecated, Removed, Fixed, Security, Documentation. Performance goes under Changed. No Tests section.
5. No internals and no provenance such as "found by review".

```markdown
### Changed

- **`watch()` callbacks receive the previous value** as a second argument. ([#70](https://github.com/sathvikc/lume-js/pull/70))
  - Migration: if you pass a function that already takes an optional second parameter, wrap it: `watch(store, 'n', (v) => format(v))`.
```

## Commits and pull requests

- Use Conventional Commits, such as `fix(core): …` or `feat(addons): …`. Types and scopes are listed in `.github/COMMIT_CHECKLIST.md`.
- Make one logical change per commit, with its tests, types, docs and changelog entry, so it can be reverted as a unit.
- The body explains why. Put no AI model names or tool signatures in commits, pull requests or code.
- `main` is curated. Work on a branch.
- A PR title has the same form as a commit and takes the type of its most significant change. Fill in `.github/pull_request_template.md`.
