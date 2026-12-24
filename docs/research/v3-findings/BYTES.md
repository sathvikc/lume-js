# Freeing room in lume.global.js

2026-12-24. 2.8.0 is 8,698 of 8,704 bytes gzipped. The graph patch makes it 8,843, so it needs 139 more bytes. Every number here is checked: a full `scripts/build.js` run per option, measured by `scripts/check-size.js`. Nothing has been changed in the library.

## Result

It fits, but only by shortening log messages. Without touching message text, the best measured total is 98 bytes.

| Set | Saves | Global on 2.8.0 | Global with the graph patch | Fits with the graph |
|---|---|---|---|---|
| **Small**: messages, minifier, lists | 137 | 8,561 | 8,701, 3 free | yes |
| **Full**: small + shared log and plugin helpers | 168 | 8,530 | 8,661, 43 free | yes |
| All messages, including two that tests check | 148 | 8,550 | 8,695, 9 free | yes |
| No message changes | 67 | 8,631 | 8,767 | no, 63 over |
| No message changes, no source map comment | 98 | 8,600 | 8,737 | no, 33 over |

`index.min.mjs` with the graph drops from 3,073 bytes, 1 over, to 3,051 with the small set and 3,050 with the full set. The limit is 3,072.

## Options, one at a time

| Change | Saves | Cost |
|---|---|---|
| Shorten ten log messages | 102 | Warnings keep what went wrong but lose some of the hints about why |
| Shorten three more messages | 46 more | Loses more hints; two tests check the old text |
| Drop the source map comment from the file | 31 | Browser devtools stop finding the map by themselves |
| Minifier: 5 passes and `unsafe_arrows` | 20 | None seen |
| Write the attribute name lists as one string and split it | 19 | One `split` per list on use |
| Share the console check between `logWarn` and `logError` | 12 | `handlers.min.mjs` grows 7 bytes |
| Share the try/catch around plugin hooks | 7 | Slightly slower plugin hooks (guessed) |

Savings don't add up exactly, because gzip already removes repeats.

## Tried and rejected

- Sharing code inside `debug.js`: 25 bytes larger. Inside `repeat.js`: 11 larger. Listing the exports in one object: 14 larger. Gzip handles the repeats better than a helper does.
- Minifier option `pure_getters`: about 12 more bytes, but it lets the minifier drop property reads, and in Lume a read is what tracks a dependency.
- Shortening internal property names in the minifier: the build failed, so the saving is UNKNOWN.

## What was tested

- Small set on 2.8.0: 652 unit tests, 100% coverage, 45 browser tests, lint, types and complexity all pass.
- The unit tests that can run against the built `lume.global.js` give the same result on 2.8.0 and on the small set: 602 pass, and the same 3 fail in both. Why those 3 fail against the built file was not looked into.
- Full set on 2.8.0: 652 unit tests, lint and complexity pass. Browser tests and coverage were not run.
- Small set with the graph patch: the same 12 unit tests fail as with the graph patch alone.

## Running it

`evidence/bytes/small-2.8.0.patch` applies to 2.8.0. For the other rows, run `python3 edits.py <checkout> <names>` on a clean 2.8.0 checkout with names from the script, such as `msgs2,arrows,lists,log,plugins`, then `npm run build`. Copy `dist-tests.config.mjs` into the checkout and run `npx vitest run -c dist-tests.config.mjs` to test the built file.
