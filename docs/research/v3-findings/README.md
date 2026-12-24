# v3 findings

Research notes from 2026-12-23, updated after 2.8.0 shipped the same day. This branch holds findings only and is not meant to be merged: code goes on its own branches cut from `main`. The notes review the `research/v3-roadmap` branch at b9b797c. The code on this branch is 2.8.0.

- [Where each v2 problem came from, and what a fix could break](BUG-ORIGINS.md). Read this before touching any of them.
- [Who v3 should be for](AUDIENCE.md): the comparison and recommendation. The owner chose htmx and Turbo apps.
- [Do people need edit conflicts reported?](CONFLICT-DEMAND.md): quotes for and against, and a no-go.
- [Freeing room in lume.global.js](BYTES.md): measured options so the graph could fit.
- [Evidence](evidence/): patches, test scripts and raw results.

## Where things stand

- 2.8.0 is released. It fixes problems 1 and 2 from [BUG-ORIGINS.md](BUG-ORIGINS.md), and the `bindLive()` part of problem 8.
- Problem 4 is fixed on `feat/gifted-goldberg-chk32i`, not merged.
- Still open: problems 3, 5, 6 and 7, which need a decision, and the two example bugs, 9 and 10.
- There is almost no room left. `lume.global.js` has 6 bytes free, `index.min.mjs` has 12, and `src/core/state.js` is at the minimum maintainability score of 50. Any core change has to simplify something first.
- The graph prototype no longer fits the budgets on 2.8.0. See section 1.

## Answer so far

No. Nothing found so far would make a developer switch to v3. The conflict idea, the last candidate, is a no-go: people want their draft kept, which swap libraries are already fixing, and conflicts between two people belong on the server. The reactive graph works and can be made to fit, but it is catch-up and not a reason to switch.

## 1. The reactive graph works in the real kernel, but needs room

`evidence/graph/B.patch` makes `computed()` lazy, always fresh, tracked inside effects and other computeds, and updated once across stores. `B.patch` applies to 2.7.0 (`src/` at d03d08b). `B-2.8.0.patch` is the same change carried over to 2.8.0, where it removes a net 243 lines.

| On 2.8.0 | Size or result | Limit |
|---|---|---|
| Core + DOM, `index.min.mjs` | 3,073 B, 1 over | 3,072 B |
| Global build | 8,843 B, 139 over | 8,704 B |
| Addons | 6,047 B | 6,144 B |
| State only | 1,411 B | 1,792 B |
| Existing unit tests | the same 12 fail, now of 652 | |
| New trace tests | 29 of 30 pass | |
| Random graph tests | 0 stale values in 500 runs | |

With this patch `state.js` scores 51.6 for maintainability, up from 50. The timings below were not repeated on 2.8.0.

| On 2.7.0 | Result |
|---|---|
| Core + DOM, `index.min.mjs` | 3,069 of 3,072 B gzip (2.7.0: 3,050) |
| Global build | 8,699 of 8,704 B (2.7.0: 8,537) |
| State only | 1,399 B (2.7.0: 1,473) |
| Existing unit tests | 12 of 624 fail, traced to laziness, the single queue, error and log contracts, and one API guard |
| New trace tests | 29 of 30 pass; the 5,000-deep chain fails |
| Random graph tests | 0 stale values, 0 needless effect runs |
| Effect re-runs | 26% slower |
| Explicit-dependency effects | 57% slower |
| Effects with 1,000 dependencies | 17% slower |
| Cached computed reads | 55% slower |

Sizes, tests and the random graph run were checked twice; the timings were measured once. Not done: real browsers, coverage gate, type declarations, a ban on writes inside a computed.

It needs a major version. It is also catch-up: Preact Signals, Vue and Solid already have this. Two smaller variants are kept as `A.patch` and `Aeager.patch`. `A` adds 1 byte to core but costs far more memory with many consumers. `Aeager` is the only one that could be a 2.x minor, and effects that already read `.value` would start re-running.

The graph mock on `research/v3-roadmap` should be treated as test cases, not an engine: failing computeds re-run exponentially, very deep chains overflow the stack, and disposing a computed that is still in use leaves its effect stale without an error.

## 2. Keeping a draft through a page update is already common

A focused quantity field was edited, then new server HTML arrived (Chromium 161).

| Setup | Draft kept | Focus kept | Other fields updated | Same-field conflict |
|---|---|---|---|---|
| Lume 2.7 `bindLive` + `innerHTML` | yes | no | no | silent, mine wins |
| Lume 2.7 `bindLive` + idiomorph | no | n/a | yes | silent, server wins |
| htmx 2 + idiomorph, defaults | no | n/a | yes | silent, server wins |
| htmx 4 `outerMorph` | yes | yes | yes | silent, depends on focus |
| Alpine morph | yes | yes | yes | silent, mine wins |
| Datastar | yes | yes | yes | silent, server wins |
| Turbo stream morph, defaults | no | n/a | yes | silent, server wins |
| Prototype, `evidence/merge/merge.js` | yes | yes | yes | fires an event |

## 3. The narrower idea: report the conflict

The prototype compares the original server value, the user's edit and the new server value for each field, and fires `lume:conflict` when both sides changed. It is 74 lines and 948 B gzip. It also works with Chrome's native `<template for>` patching.

Reasons for doubt:

- It works without Lume's store, so any library can copy it.
- pywire, phlex-reactive and htmx 4 each do part of it. The merge rule is not new.
- Replacing a field during IME composition corrupts the text, and color inputs raise a false conflict.
- Multi-selects are unsupported, and fields need stable names.
- The estimate that it makes developers switch is 15 to 20 percent, and that is a guess.

Dropped on 2026-12-24. See [CONFLICT-DEMAND.md](CONFLICT-DEMAND.md).

## Next steps

1. Don't start v3. Keep 2.x small and stable.
2. The size limits can go up for changes that add value (the owner's call, 2026-12-24), so the savings in [BYTES.md](BYTES.md) aren't needed.
3. Merge the fix for problem 4, then decide problems 3, 5, 6 and 7.
4. Keep the graph patch on file. If it is ever used, the slowdowns above have to come down first.

Other open questions for the owner: what wrapping the same object twice should mean, and whether the store should still win over text typed before startup.

## Running the evidence

On Node 26 set `NODE_OPTIONS=--no-experimental-webstorage`, or the persist tests fail.

- Graph: apply `B-2.8.0.patch` to 2.8.0, or one of the other patches to d03d08b. Then copy `trace.test.js` into `tests/`, run `npm run build`, then `node fuzz.mjs <dist> 500` and `node --expose-gc wide.mjs <dist>`.
- v2 probes: `node evidence/v2/origin-probe.mjs <checkout>` runs against any commit's `src/`. `v2-probes.mjs` and `v2-more.mjs` need an installed `lume-js`. The two `mock-*.mjs` files need `graph-mock.mjs` from `research/v3-roadmap` in a sibling `graph/` folder.
- Merge harness: kept as a record. It needs Playwright, the peer libraries and a copy of `src/` as `lume-src/` beside it; the paths at the top of `run.mjs` show the layout. In `results.json` the prototype and Morphlex rows are outdated: use the `results-*PROTO.json` and `results-chromiummorphlex.json` files.
