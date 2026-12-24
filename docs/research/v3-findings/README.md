# v3 findings

Research notes from 2026-12-23. This branch holds findings only and is not meant to be merged: fixes go on their own branches cut from `main`. It reviews the `research/v3-roadmap` branch at b9b797c against `main` at d03d08b (2.7.0).

- [Where each v2 problem came from, and what a fix could break](BUG-ORIGINS.md). Read this before touching any of them.
- [Evidence](evidence/): patches, test scripts and raw results.

## Answer so far

No proven breakthrough for v3. There is a workable engine for it (a shared reactive graph) and one risky idea worth testing (telling the user when their edit conflicts with a server update). No direction has been chosen, and nothing here has user evidence behind it.

## 1. The reactive graph fits the real kernel

`evidence/graph/B.patch` makes `computed()` lazy, always fresh, tracked inside effects and other computeds, and updated once across stores. It applies to `src/` at b9b797c, whose `src/` equals d03d08b, and removes a net 236 lines.

| Check | Result |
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

Drop it if about five htmx or Datastar users say last write wins is fine, or if htmx or Datastar ships a conflict event.

## Next steps

1. Fix the small v2 defects from [BUG-ORIGINS.md](BUG-ORIGINS.md), one branch per fix.
2. Try the conflict idea as an opt-in 2.x addon and show it to real users.
3. If v3 goes ahead, use the graph as its engine. Get the slowdowns under 10% and free some bytes first.

Open questions for the owner: which audience v3 is for, what wrapping the same object twice should mean, and whether the store should still win over text typed before startup.

## Running the evidence

On Node 26 set `NODE_OPTIONS=--no-experimental-webstorage`, or the persist tests fail.

- Graph: apply one patch, copy `trace.test.js` into `tests/`, run `npm run build`, then `node fuzz.mjs <dist> 500` and `node --expose-gc wide.mjs <dist>`.
- v2 probes: `node evidence/v2/origin-probe.mjs <checkout>` runs against any commit's `src/`. `v2-probes.mjs` and `v2-more.mjs` need an installed `lume-js`. The two `mock-*.mjs` files need `graph-mock.mjs` from `research/v3-roadmap` in a sibling `graph/` folder.
- Merge harness: kept as a record. It needs Playwright, the peer libraries and a copy of `src/` as `lume-src/` beside it; the paths at the top of `run.mjs` show the layout. In `results.json` the prototype and Morphlex rows are outdated: use the `results-*PROTO.json` and `results-chromiummorphlex.json` files.
