# Lume.js test coverage audit

Audited upstream [main at 1a48632ee4a9b6989d59e7fe8c09c86e3b5771d8](https://github.com/sathvikc/lume-js/tree/1a48632ee4a9b6989d59e7fe8c09c86e3b5771d8) in a fresh clone. GitHub's [latest release v2.6.0](https://github.com/sathvikc/lume-js/releases/tag/v2.6.0) points to `f6508a2`. Only the Pages workflow changed since then. The local pack's `src/`, `dist/` and `package.json` matched the npm 2.6.0 tarball byte for byte.

**Test the destination of the next edit first.** An input can show the correct text and still overwrite a different field. A second failure can send the edit to a detached record. Both survived the existing 100% coverage gate.

## P1 · Reproduced wrong writes and stale results

Each case is independent. For browser cases, start with an empty `<main>` after load and set `const root = document.querySelector('main')`. Use the following public imports. In a plain HTML fixture the corresponding modules are the same-version `dist/index.min.mjs`, `addons.min.mjs` and `handlers.min.mjs`. Wait for observer delivery before interacting. For normal store writes, `await 0` below yields to the already queued flush.

```js
import { state, batch, bindDom, effect, withReadObserver } from 'lume-js'
import { bindLive, computed, repeat, watch, withPlugins } from 'lume-js/addons'
import { on } from 'lume-js/handlers'
```

### 1. A reused input writes the previous key

```js
root.innerHTML = '<input data-bind="a">'
const s = state({a:'A', b:'B'})
bindLive(root, s)
const input = root.firstChild
input.dataset.bind = 'b'
await 0
```

The field shows B. Fill it with E and the store becomes `{a:'E', b:'B'}`. Remove `data-bind`, await delivery and fill F. Now `a` is F. Expect `{a:'A', b:'E'}` after both edits. Test sibling paths on one nested store too. Switching to a different store worked.

`src/core/bindDom.js:128–133,184–189` refreshes the delegated input destination only when the target object changes. `src/addons/bindLive.js:66–72,88–93` removes subscriptions without clearing that destination. Extend `tests/addons/bindLive.test.js:242` beyond the span, and use a connected input in `e2e/live-swap.spec.js`. The detached event at test line 112 cannot reach the root listener.

### 2. A nested batch sends edits to a previous record

```js
root.innerHTML = '<input data-bind="user.name">'
const first = state({name:'old'}), second = state({name:'new'})
const s = state({go:false, user:null})
s.$subscribe('go', v => { if (v) batch(() => { s.user = second }) })
bindDom(root, s)
s.go = true
s.user = first
await 0
```

The store points to second. The field shows old and filling it changes first. Expect new, then only second to change. With fields `a` and `b` initially zero, let the subscriber for `a` batch `b=2` when `a` is truthy. Write `a=1` then `b=1` in one turn. A watcher on `b` sees `[0,2,1]`. A subsequent write of 3 reports 1 as the previous value. Assert the final delivery is 2 and the next previous value is 2. Wrapping the initiating writes in an outer batch ends correctly.

`src/core/state.js:137–153` resumes an old snapshot after the nested synchronous drain in `src/core/batch.js:41–60,125–137`. The fix in `3ae90e8` and `tests/core/batch.test.js:282–315` cover writing **already delivered** keys. Reverse that order and combine with `tests/core/bindDom.test.js:946–992`.

### 3. Unbinding and rebinding before a flush replays stale data

```js
const s = state({n:0}), seen = []
const off = s.$subscribe('n', () => {})
s.n = 1
off()
s.n = 2
s.$subscribe('n', v => seen.push(v))
await 0
```

Got `[2,1]`. Rebinding a span in the same sequence visibly rolls 2 back to 1. Expect only `[2]`. The zero-listener shortcut from `f2be7da` skips updating an older queued value (`src/core/state.js:133–139,248–255,294–313`). Combine the separate timing cases in `tests/core/state.test.js:581–608`. Also retain an unrelated listener and register a late `watch` on n with `immediate:false` just after setting n to 1. It currently receives a duplicate `(1,1)` with no subsequent write. Pin the distinction from a genuine write-and-revert (`docs/design/design-decisions.md:762`).

### 4. A pure computed can stay stale indefinitely

```js
const s = state({x:0}), c = computed(() => s.x * 2)
c.subscribe(v => { if (v > 2) batch(() => { s.x = 1 }) })
s.x = 2
await 0
```

Got `x=1`, `c.value=4`, deliveries 0,4. Expect 0,4,2 and a final cache of 2. Starting with `batch(() => { s.x = 2 })` works. The subscriber opens a synchronous drain while the tracking effect is running. The guard at `src/core/effect.js:104–106`, excluded from V8 coverage as unreachable, drops that run. Extend the same-flush fixes in `e0bf948` and `tests/addons/computed.test.js:226–251` with both starting schedules.

### 5. Adding a plugin makes a write-only field trigger its own effect

```js
const s = withPlugins(state({name:'anna', label:''}), [{onNotify(){}}])
let runs = 0
effect(() => { runs++; s.label = s.name })
await 0
s.label = 'manual'
await 0
```

Got `label='anna'` and four runs. With an empty plugin list the edit survives and the effect runs once. Expect the latter for both, then change name to confirm real dependencies still work. The wrapper reads the previous label under active tracking (`src/addons/withPlugins.js:119–120`, `src/core/state.js:276–282`). Add this to `tests/addons/withPlugins.test.js` beside the empty-list control at line 165.

### 6. A stopped auto-effect can resume tracking

```js
const s = state({x:0}), log = []
const stop = effect(() => log.push(s.x))
watch(s, 'x', v => { if (v === 1) stop() })
s.x = 1
await 0
s.x = 2
await 0
```

Got `[0,1,2]` instead of `[0]`. The second write proves subscriptions returned. The watcher removes listeners after the run has been queued (`src/core/state.js:261–265`, `src/core/effect.js:104–139`). Test both microtask and batch delivery, watcher-first ordering, and stopping inside a run before another read. Explicit dependencies already guard pending work (`tests/core/effect.test.js:400`).

### 7. Typing a valid number can commit a different magnitude or sign

Use `<input type="number" step="any" data-bind="n">` with `state({n:null})` and `bindDom`. Compare a second unbound control. From empty, Playwright `pressSequentially('1e-3')` produces **−3** in both field and store. The native control keeps `1e-3` (0.001). Likewise `1e2` becomes 2 instead of 100. Ordinary decimals passed. An incomplete exponent reads as NaN, which the next render writes back into the field (`src/core/bindDom.js:251–257,278–281`). Add a browser test that checks final `valueAsNumber` and store equality while retaining the empty-field NaN behavior. Assigning a finished string as in `tests/core/bindDom.test.js:142,317` misses the editing sequence.

A separate npm 2.5.0 control reproduced the numeric batch sequence in 2 and the core traces in 3–6. These predate 2.6.0. Case 1 concerns the new live binder (`3f93ca1`). No earlier-version claim for case 7.

## P2 · Other reproduced failures and focused tests

| Area | Smallest useful regression |
| --- | --- |
| Computed delivery | Start with `s.x=0`, `c=computed(()=>s.x*2)`. Subscribe A then B and batch x to 1. If A unsubscribes itself on 2, B sees only 0. If A instead throws only on 2, the cache becomes undefined and B gets undefined. In both cases expect B to see 0,2 and the cache to stay 2. A live array splice skips B, and notification is inside the computation catch (`src/addons/computed.js:75–95,121–133`). Separate these from actual computation errors in `tests/addons/computed.test.js:93–143`. |
| Conditional reads | Start with `{show:true,price:1,qty:2}`. Subscribe to `computed(()=>[s.show?s.price:s.qty])` with `v=>seen.push([v[0],s.price])`. Set show false, await, then set price to 9 and await. Got `[[1,1],[2,1],[2,9]]`. Expect only the first two. Subscriber reads inside tracking keep the dropped key alive (`src/addons/computed.js:71–84`). Test alongside `tests/core/effect.test.js:125–150` with a fresh array result so equality cannot hide an extra calculation. |
| Subscription ownership | Register the same function twice on x. Call only the first handle twice, then change x. Neither registration fires. Expect one call. Also let the first of two distinct `$beforeFlush` hooks unregister itself. The second misses that update. Test independent handles and callback counts in `tests/core/state.test.js:187,430` (`src/core/state.js:110–117,248–255,334–346`). |
| Row lifetime | For `[1,2]` with identity keys, have `create` return a cleanup logging each ID. Throw in `remove` for 1 and call stop. Only cleanup 1 runs and both rows remain. Assert both cleanups once and an empty container even if the error propagates. Separately, `repeat(root,computed(()=>[1]),'value',{key:x=>x,render:()=>calls++})` renders twice on mount. Expect once, while retaining support for a non-immediate generic subscriber. See `src/addons/repeat.js:572–605`, `tests/addons/repeat.test.js:133–158`. |
| Keyboard selection | Render keyed template inputs for two items with titles abcdef and ghi. Focus the first, call `setSelectionRange(1,3,'backward')`, then reverse by assigning a new array. Focus and offsets survive, direction changes to forward. Assert all three plus node identity. A same-key replacement with title abcdefg collapses the range to 7,7 because capture follows the value write. Specify that separate replacement policy before asserting offsets. See `docs/guides/lists.md:3`, `src/addons/repeat.js:254–273,527–552`, `tests/addons/repeat.test.js:1418–1449`. |
| Typed teardown | A strict packed consumer accepts `withPlugins(state({x:0}),[]).$dispose()`, which throws because the empty-list path returns the original store. Preserve that identity and test that types require a guard when the list can be empty (`src/addons/withPlugins.js:37–38`, `src/addons/index.d.ts:509–512`). |

## Coverage map and open contracts

All test paths below are relative to `tests/` unless prefixed by `e2e/`. Counts include script and site tests. A browser page loading without errors gives little evidence about later interactions.

| Source and exports | Existing evidence | Missing assertion or limit |
| --- | --- | --- |
| `core/state,brand,batch,effect` · state, withReadObserver, batch, effect | Matching core suites, `state-entry` in Node, `integration:23–88`, brand through `addons/index` and state tests | Cases 2–6. Nesting the **same** observer around three reads (before, inside, after) recorded two. Specify nesting semantics and assert the outer observer survives (`src/core/state.js:77–83`). |
| `core/bindDom`, `addons/bindLive` · built-ins, paths and input | Matching suites, `integration:140–206`, `e2e/live-swap`, `e2e/template-list` | Cases 1, 2, 3, 7. Ordinary reactive object replacement passed. Moving a bound input into an existing nested live scope and then typing updated **both** stores. Specify scope precedence over move retention, preserve ordinary within-scope moves (`src/addons/bindLive.js:59–85`, design decisions lines 648–690). |
| `addons/computed,watch,repeat` and focus/scroll helpers | Matching suites, `integration:90–139,208–234,331–355`, `e2e/template-list` checks identity and selection class | Count callbacks, verify active element and selection direction, test scroll anchoring with real layout. The “computed + bindDom” test at `integration.test.js:47–65` writes text manually. |
| `handlers/*` · show, className, classToggle, stringAttr, boolAttr, ariaAttr, on, htmlAttrs, formHandlers, a11yHandlers | `handlers/index`, form integration, `e2e/string-attr` | Removing `data-onclick` from a retained live button still ran its old action after observer delivery. Specify whether removal should detach it. Ordinary `bindDom` cleanup explicitly retains listeners. Setting the key to null detached correctly. Test Tab/Enter and ARIA state together. A target `on('input')` sees the previous store value before the delegated root handler runs, consistent with event order (`src/handlers/on.js:34–58`). |
| Other addons · withPlugins, debug/createDebugPlugin, isReactive, createCleanupGroup, persist, hydrateState | Matching suites plus `addons/index`, `integration:235–312`, `e2e/todo` reload. Logging exercised through callers | Test plugin effects, real cleanup counters and storage after repeated mount/dispose. Keep a packed Node assertion for `hydrateState()`, which returned `{}` here. Pending saves are intentionally cancelled on dispose. |
| Entries `index,state,all,addons/index,handlers/index`, declarations | `index.test.js:35` compares source exports. `scripts/build-cdn.test.js:15–59` loads real temporary minified modules in Node with different minifier options from `scripts/build.js:36–55`. Playwright uses source aliases (`vite.config.js:22–37`). | Run the production pack in an isolated consumer. Check the four public imports, strict types, kernel without DOM, shared reactivity, and a plain HTML page per supported bundle combination. `repeat('#list',s,'people',{key:p=>p.id,template:true})` infers unknown for p under strict NodeNext and Bundler. An explicit item generic passes (`src/addons/index.d.ts:347–352`). |

**Design limits.** Static `bindDom` scans once. Template rows are one-way snapshots. Reading `computed.value` is untracked. Explicit-dependency effects remain asynchronous after a batch. An initial throwing effect can leave subscriptions by documented design. The standalone minified kernel is a separate runtime and the global deliberately omits `bindLive` (`docs/design/design-decisions.md:415–445,666–689,948–959,1066–1083`). Keep regression fixtures in plain HTML and JS with no new runtime dependencies.

## Verification

- Node 24.22.3, locked install. `npm run validate`, `npm run size` and `npm run test:e2e` passed. Vitest ran 570 tests in 24 files, reporting 100% across 2,765 lines/statements, 700 branches and 128 functions. Chromium ran 28 checks, including 13 page-load checks. V8 ignores the reachable guard in case 4.
- Outside the checkout, installed the local tarball and compared exports with source and minified entries. The standalone kernel passed in Node. The npm kernel shared state with core and addons. The actual global exposed the expected 27 names. Strict TypeScript 5.9.3 passed for the DOM-free kernel with only ES2020 libraries.
- Served packed files over loopback without Vite. Exercised source, split ESM, minified ESM and global in Chromium 156 and Firefox 157 where applicable. The extra keyboard and nested-record checks used minified ESM. One independent read-only reviewer reproduced the main scheduling, binding and cleanup findings and challenged the scope, retained-listener and selection expectations above.
- WebKit lacked host libraries. Historical browser minimums, Safari, assistive technology, IME, live CDN delivery and long-running memory behavior remain unverified. No runtime or test changes.
