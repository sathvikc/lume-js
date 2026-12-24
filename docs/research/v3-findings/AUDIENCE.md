# Who should v3 be for?

Update, 2026-12-24: the owner chose htmx and Turbo apps. The follow-up found no reason for them to switch; see [CONFLICT-DEMAND.md](CONFLICT-DEMAND.md).

Step 1 of the v3 question, 2026-12-24. Every claim is marked **checked** (I read the source or ran it today), **recalled** or **guessed**. Search coverage: Hacker News, vendor docs, blogs, npm and jsDelivr. Reddit and the GitHub issue trackers were blocked from this environment, so complaints that live only there are missing.

## Recommendation

Server-rendered apps, narrowed to teams using htmx or Turbo for multi-user, form-heavy back-office pages. It is the only audience with proven growth, a Lume feature built for it, and a place where an edit conflict can happen.

This is a choice of where to test, not evidence that v3 should exist. As a general state library Lume has no switching reason in any of the three groups. If the conflict idea fails here, the honest answer is no v3.

| | Server-rendered | Tiny state, no build | Embedded widgets |
|---|---|---|---|
| Demand visible | Strong | Real, already served | Weak in public |
| Who they use now | Alpine, Stimulus, plain JS, now `hx-live` | nanostores, Preact Signals, Alpine | Plain JS, Preact, Svelte |
| What Lume does better | Smaller than Alpine, works under strict CSP | HTML binding included | Half the size of Preact in one test |
| Why they would not switch | Alpine passes the same tests | nanostores is far smaller and widely used | Plain JS is 10 times smaller, Preact feels like React |
| Can edit conflicts happen? | Yes | No server HTML arrives | Rarely (guessed) |
| Verdict | Test here | Drop | Drop as a v3 target, keep supporting |

## Server-rendered apps

For:

- Checked: among Django developers, "HTMX has grown from 5% in 2021 to 24%, while Alpine.js has grown from 3% to 14% usage." [JetBrains, State of Django 2025](https://blog.jetbrains.com/pycharm/2025/10/the-state-of-django-2025/)
- Checked: jsDelivr served 818,078,358 htmx hits in the last year, against 472,365,101 the year before. Hits count requests, not sites. [htmx stats](https://data.jsdelivr.com/v1/stats/packages/npm/htmx.org?period=year)
- Checked: mixing Alpine with morph swaps hurts some teams. One project recorded "Four bugs in 30 days, all the same shape" and made it policy to prefer server HTML over Alpine bindings there. [Dazzle ADR-0022](https://manwithacat.github.io/dazzle/adr/0022-alpine-bindings-vs-idiomorph/)
- Checked: some users dislike Alpine's CSP answer. "Alpine's CSP support story is too weird for me to want to deal with." [aaronbrethorst, 2024](https://news.ycombinator.com/item?id=42024005)

Against:

- Checked: in the browser test below, Alpine does everything Lume does when its state sits outside the swapped region.
- Checked: htmx 4 now has its own reactive layer, [`hx-live`](https://four.htmx.org/extensions/hx-live), at 5,749 B gzip. The earlier notes missed it. htmx 4 is npm's `next` (4.0.2) and [is due to become `latest`](https://htmx.org/essays/the-fetchening/) in "early-2027ish". My reading (guessed): this closes most of the gap a Lume addon would fill.
- Checked: the CSP gap is closing too. Alpine now ["supports most of Alpine's inline expression syntax"](https://alpinejs.dev/advanced/csp) in its CSP build, and that build got 25,152,357 jsDelivr hits in the last year against 2,318,472 the year before. A user says: "Alpine CSP version works fine." [jazoom, 2025](https://news.ycombinator.com/item?id=43660084)

### Browser test

A counter is clicked twice, htmx swaps in new HTML that shows it, then it is clicked again. Chromium 159, all versions current on npm today. Checked, one run per row plus a repeat.

| Setup | Count kept and still live after the swap | Works with a nonce CSP and no `unsafe-eval` |
|---|---|---|
| Lume 2.8.0 `bindLive()`, 8,705 B | yes | yes |
| Alpine 3.17.6, state outside the region, 19,915 B | yes | no |
| Alpine CSP build, state outside the region, 23,897 B | yes | yes |
| Alpine, state inside the region | no, resets to 0 | no |
| petite-vue 0.4.1, 7,080 B | no, new HTML is never bound | no |
| htmx 4 with `hx-live`, 5,749 B more | yes | no |
| htmx 4 with `hx-live` and `hx-csp` `safeEval`, 7,362 B more | yes | yes, with a nonce on every element |

Sizes are the whole script-tag file at gzip level 9, without htmx itself. So Lume's edge over the Alpine CSP build is about 15 KB. Nobody I found says they would switch for that.

## Tiny state library, no build step

For: people do want this. "I've been a happy user of nanostores to manage state in vanilla JS." [kirillrogovoy, 2024](https://news.ycombinator.com/item?id=41444188), checked. "I love nanostores, a 286 byte (!) state manager" [yawnxyz, 2025](https://news.ycombinator.com/item?id=45618935), checked.

Against:

- Checked: both quotes are from people who already have an answer. npm downloads last month were 94,551,396 for nanostores, 80,059,131 for `@preact/signals-core` and 950 for lume-js. Most of the first two are probably pulled in by other packages (guessed).
- Checked: the closest thing to Lume, petite-vue, has had no release since 2022-01-18, and a user who left it moved to full Vue, not to another tiny library: "I'd strongly recommend against starting projects with PetiteVue and just use the ESM build of Vue.js". [mythz, 2025](https://news.ycombinator.com/item?id=45245768)
- Checked, and pointing the other way: petite-vue's jsDelivr hits still doubled in a year, from 8,509,994 to 18,360,766. People keep using it without updates.
- Checked: the field is crowded. One search returned more than ten similar libraries, Lume among them.
- Checked: Lume already pitched this. Its [Show HN](https://news.ycombinator.com/item?id=46369033) got 7 points and 3 comments. One comment reported that no example worked.
- The graph would only bring Lume level with these libraries, as the README already says.

## Embedded widgets

The same small form (live greeting, send button) was bundled with esbuild, minified and gzipped. All versions were run in Chromium and behaved the same. Checked.

| Version | Size |
|---|---|
| Plain JS | 261 B |
| nanostores 1.5.5 | 747 B |
| Preact Signals Core 1.15.0 | 1,876 B |
| Lume 2.8.0 | 2,633 B |
| Preact 11.3.0 with hooks | 5,715 B |
| Svelte 5.63.0 | 24,188 B, higher than I expected and not confirmed with Svelte's own tooling |

For: size is a real concern. "every kilobyte matters". [Ferndesk, 2026](https://ferndesk.com/blog/building-embeddable-widgets-with-svelte), checked.

Against:

- Checked: that author picked Svelte. A vendor who competes on size chose no library at all: "Ship vanilla JS. No framework runtime." [Trustfolio](https://dev.to/ahnhyeongkyu/how-trustfolios-testimonial-widget-stays-under-5kb-while-the-rest-of-the-market-ships-65-125kb-32ee)
- Checked: Sentry rebuilt its feedback widget and took the larger option. It judged that "the marginal difference in framework size would become negligible" and preferred Preact because it resembles React. [Sentry](https://blog.sentry.io/preact-or-svelte-an-embedded-widget-use-case/)
- Checked: Lume can't take a shadow root as its root. `bindDom(shadowRoot)` throws; an element inside one works. Many widget guides build on shadow DOM.
- Checked: my Hacker News searches found nobody asking for a new library for widgets. That is weak evidence, since these teams may not post there.

## Lume's own usage

Checked: 45 GitHub stars, one issue from someone else, and 28,217 jsDelivr hits in the last year. 10,418 of those are for version 2.2.1, nearly all for the one-file `lume.global.js` and its source map. That could be one real site or a bot: UNKNOWN. If you know who it is, talk to them first.

## Does lume-ssr change this?

No. Checked against `evolution/standalone-ssr` at db2be5d (0.1.1, unpublished); its 158 tests pass. "Server-rendered apps" above means teams whose existing backend (Django, Rails, Laravel, Go) sends HTML, usually with htmx or Turbo. lume-ssr is a way to write that HTML in JavaScript, so it only reaches teams with a JavaScript server.

- Checked: as an audience it is tiny. npm shows 53 downloads last month, for the old 1.0.0.
- Checked: its niche is taken. Hono ships [JSX rendering with Suspense and streaming](https://hono.dev/docs/guides/jsx) and had 524,703,275 downloads last month, though many of those won't use the JSX part (guessed). `preact-render-to-string` had 65,792,401.
- Checked: the branch is deliberately independent of Lume.js, and its own cart comparison concludes: "If the server can return trusted HTML, use it."
- Checked: no example on the branch uses lume-js for live server updates or conflicts.
- It is useful as a test bench: a small server we control, whose inventory form can be extended to two people editing one record.

Running the two together (lume-js 2.8.0, `evidence/audience/ssr-pair.mjs`, Chromium 159, checked):

| Case | Result |
|---|---|
| Default settings on both sides | The client finds no data: lume-ssr writes `__lume_state__`, lume-js reads `__LUME_DATA__` |
| User types 3 before startup | Replaced by the server's first value, 1 |
| Server sends new values, nobody has edited | The page keeps showing the old values |
| User typed 3, server sends 5 and a new note | The page keeps 3 and the old note, with no warning |

The last three are problems 6 and 7, which are documented behavior and wait for a decision. The third row matters most: the pair can't show a plain server update, so it has to be solved before conflict reporting means anything on Lume's own store.

## What would change this

- Pick widgets if a team with a size budget says plain JS became unmanageable and Preact is too big.
- Pick tiny state if someone names something nanostores or Preact Signals can't do.
- Drop server-rendered apps, and v3 with them, if step 2 finds few people losing edits or finds them content with last write wins.

## Running it

`node evidence/audience/swap-csp.mjs <tarballs> <htmx4 dist>` repeats the browser test; results are in `swap-csp.jsonl`. The widget sources are in `evidence/audience/widget/`.
