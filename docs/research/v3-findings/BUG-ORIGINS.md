# Where each v2 problem came from

For every problem: the commit that introduced it, why that code exists, and what a fix must not break. Checked against `main` at d03d08b by running `evidence/v2/origin-probe.mjs` on older commits, not only by reading blame. Dates are commit dates; versions are the first tag containing the commit. Line numbers refer to 2.7.0.

Status: 1, 2 and the `bindLive()` part of 8 are fixed in 2.8.0. The rest are open.

| # | Problem | Introduced | On purpose? | Verdict |
|---|---|---|---|---|
| 1 | Calling a computed's unsubscribe twice removes another subscription | 51d1091, 0.4.0 | No | Fixed in 2.8.0 |
| 2 | A subscriber that throws on its first call stays subscribed | 74fffef, 0.1.0 for stores; 51d1091, 0.4.0 for computed | No sign of it | Fixed in 2.8.0 |
| 3 | An effect that throws on its first run stays subscribed | c7f9a8e, 0.4.0; kept by c633af0, 2.4.0 | Yes since c633af0, and documented | Leave for a major |
| 4 | Writing through `withPlugins()` inside an effect overwrites later edits | 592d4b6, 2.0.0-beta.2 | No, a regression | Fixed on `feat/gifted-goldberg-chk32i`, not merged |
| 5 | Wrapping the same object twice misroutes subscriptions | 74fffef, 0.1.0 | Re-wrapping is allowed on purpose, the misrouting is not | Decide the meaning first |
| 6 | Text typed before startup is replaced by the store | 74fffef, 0.1.0 | Yes: "The store wins" | Not a bug, needs a design decision |
| 7 | `bindLive()` ignores new server values | 3f93ca1, 2.6.0 | Yes, tested and documented | Not a bug, needs an opt-in feature |
| 8 | `on()` listeners stay after the binding ends | 43a6703, 2.3.0; visible with 3f93ca1, 2.6.0 | Documented | `bindLive()` part fixed in 2.8.0; `bindDom()` unchanged on purpose |
| 9 | Form example keeps a stale username check | ecb2f05, 0.4.1 | No, a regression | Example only, safe to fix |
| 10 | Todo example loses its empty message | ff11857, 0.5.0 | No | Example only, safe to fix |

## 1. Computed unsubscribe called twice

Code: `src/addons/computed.js:135-140`. If the same function is subscribed twice, calling the first handle twice removes both.

History: the first version (7fa9559) kept subscribers in a `Set`, so the same function could only be registered once. 51d1091 rebuilt `computed()` on `effect()` and switched to an array, which allows duplicates, but the unsubscribe still searches by function. The store had the same fault until f2d6dc1 (2.6.1) made its handles single use. Computed was missed.

Do not break: 9d478ce (2.6.1) made delivery survive a subscriber that unsubscribes mid-delivery. Its loop checks `subscribers[i] === callback`, so the array must keep holding the callbacks themselves. A flag per handle is enough; wrapping the callbacks is not needed.

Fixed in 2.8.0 (b39bd3a) with a flag per handle.

## 2. A subscriber that throws on its first call

Code: `src/core/state.js:396-402` and `src/addons/computed.js:127-132`. Both add the subscriber, then call it. If that call throws, the caller gets no unsubscribe function, and the subscriber runs again on the next change.

History: the store has added before calling since the first version. Computed began calling immediately on subscribe in 51d1091. No commit message, test or doc explains keeping the subscriber after a throw.

Do not break:

- 77dc8b4 (2.6.1) wraps the subscriber when a write is pending, so it does not get the same value twice. Cleanup must use the handle from `addListener`, not search for the original function.
- 19d9e8b (2.3.0) returns a shared no-op handle over the 1,000 cap and skips the immediate call. Keep that early return first.
- The error must still reach the caller.
- `bindDom` paths also use `$subscribe`, so a throwing first write now removes that binding. Test this case.

Tried, together with fix 1: 624 of 624 tests pass. Core goes from 3,050 to 3,060 of 3,072 B, leaving 12 bytes. The computed half of the trial uses `subscribers.pop()`, which removes the wrong entry if the callback subscribes something else before throwing. Use the handle from fix 1 instead, and add a test for it. The patch is a trial, not a finished fix.

Fixed in 2.8.0 (4862fee) that way. One trade was accepted: if a custom handler throws while an object in its path is being replaced, the binding stays idle until the next replacement. Before, it could recover on the next change, but it also kept running after `stop()`.

## 3. An effect that throws on its first run

Code: `src/core/effect.js:132-137` and `239-261`.

Effects have behaved this way since c7f9a8e, whose message does not say why. It became an explicit choice in c633af0, which made effects reuse subscriptions and carries the comment "Keep every subscription ... so the effect stays reactive after a throwing run". `docs/api/core/effect.md` documents both the behavior and the lack of a stop function.

A fix must separate the first run from later ones. Later runs must keep their dependencies, or one bad value would switch an effect off for good. Changing the first run alters documented behavior, so it belongs in a major.

## 4. Plugin write inside an effect

Code: `src/addons/withPlugins.js:120`, `const oldValue = target[key]`.

This is a regression with a known cause. The probe keeps the user's edit at the commit before 592d4b6 and loses it at 592d4b6. While plugins lived inside `state.js`, `target` was the plain object, so reading the old value was not tracked. 592d4b6 moved plugins to an addon that wraps the store, so the same line became a tracked read, and the effect now depends on the key it writes.

Do not break:

- `onSet` hooks receive the old value as their third argument.
- 7619963 compares old and new values so `onNotify` is not queued when nothing changed.
- 831795c shares the store's flush through `$beforeFlush`. A fix must not bring back a second microtask.

There is no untracked read today: nested read observers all see every read. A fix therefore needs a small addition to core, which has 12 bytes free in 2.8.0. The docs promise this fix for 3.0 and give a workaround: write through the original store.

Fixed on `feat/gifted-goldberg-chk32i` (2026-12-24, not merged) by adding `untracked(fn)` to the core and reading the old value with it.

## 5. Wrapping the same object twice

Code: `src/core/state.js:364` and `379`. `$beforeFlush` and `$subscribe` are stored on the caller's object, so a second `state(obj)` replaces the first store's methods. Subscriptions made through the first store before that keep working. Later ones go to the second store.

History: storing the methods on the object goes back to the first version. A test in `tests/core/state.test.js` requires that wrapping twice does not throw.

Decide first whether a second wrap returns the existing store, makes an independent one, or is an error. Returning the same store is the most predictable, but it needs a lookup table in the smallest bundle and changes identity for anyone relying on two separate proxies. Throwing breaks the existing test.

## 6. Text typed before startup

Code: the immediate `$subscribe` call reaching `applyBindValue` in `src/core/bindDom.js:261`.

This is the documented design. `docs/guides/ssr-hydration.md` says "The store wins", and binding has written the store's value first since 0.1.0. b14ee90 (2.6.1) skips the write only when the field already shows that value.

Treating every edited-looking field as a user draft would be risky. Browsers restore and autofill fields on reload, so stale text could override the store or values restored by `persist()`. Page scripts can also set a field before binding. If this changes, make it opt-in and test reload, back and forward, autofill and `persist()`.

## 7. `bindLive()` and new server values

Code: `src/addons/bindLive.js:59-65`.

3f93ca1 added `bindLive()` so that inserted HTML shows the store's current values. The test "binds swapped-in HTML to the current values" and `docs/api/addons/bindLive.md` both state it. For a value the client owns, such as a cart count, this is right: a swapped fragment must not reset it.

Accepting server values by default would break that. It needs an explicit choice per field or per region, which is what the conflict prototype explores. Losing focus on an `innerHTML` swap comes from the browser replacing the element, not from Lume.

## 8. `on()` listeners that stay attached

43a6703 tracked listeners only so that a new function replaces the old one, and handlers had no way to clean up. `bindLive()` in 3f93ca1 made this visible, because bindings can now end while the element stays.

2.8.0 adds `detach()` for `bindLive()` (98a1869), plus a follow-up for clicks that change the binding (319a9b3). It leaves `bindDom()` unchanged on purpose.

## 9. Form example, stale username check

Code: `examples/form-heavy/main.js:109-114`.

17cee93 raised the request counter on every call, which was correct. ecb2f05 added an early return for short names above that line, so an older request can still finish and write its result. The probe found no visible effect: the message stayed empty and Next stayed disabled.

Fix: raise the counter before the length check. Keep the early return, which avoids checking names that are too short.

## 10. Todo example, missing empty message

Code: `examples/todo/main.js:89-102`.

ff11857 moved the list to `repeat()` and put the message in an effect that reads `filteredTodos.value`. Computed values are not tracked by effects, so it never runs again. `repeat()` also removes children it did not create, including this message.

Fix: move the message outside the list and update it from `filteredTodos.subscribe()`. Do not change `repeat()`: removing foreign children is part of how it owns the list.

## Working order

1. Examples 9 and 10, separately. They don't touch the library.
2. Problems 3 and 5 to 7 wait for a decision. None of them is a quick patch, and core has no room for one that adds code.
