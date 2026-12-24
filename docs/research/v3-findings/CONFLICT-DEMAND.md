# Do people need edit conflicts reported?

2026-12-24. Steps 2 to 4 for the chosen audience, htmx and Turbo apps. Every claim is marked checked (read or run for this note), recalled or guessed. Quotes are exact.

## Verdict: no-go

No conflict addon, and no v3 built on this idea. People do lose edits, but it splits into two problems and Lume is the right fix for neither.

1. **"The page update ate what I was typing."** Common in the htmx, Turbo and Livewire trackers. People want the draft kept, not a report. That is a fix inside the swap library, and htmx 4, LiveView and Datastar already do part of it.
2. **"Someone else saved over my change."** Real in apps such as wikis and admin panels. It has to be caught by the server at save time: a form that gets no live updates never learns that anyone else saved, so no browser library can detect it. The browser's part is showing a message.

What's left for a browser library is a conflict in a form that also receives live updates. No thread I read in the library trackers asks for that to be reported (checked). About five lines on hooks Turbo 8 and htmx 4 already have can do it, without Lume (checked).

This meets the drop condition set in [AUDIENCE.md](AUDIENCE.md) for the reason "someone else already solves it", not "nobody loses edits".

## Evidence for: drafts lost to a page update

- [htmx #4184](https://github.com/bigskysoftware/htmx/issues/4184), open, 2026-11-02, the strongest case. "The typed text reaches neither the page nor the server." It asks htmx itself to treat a value as the user's when it "differs from what the request that produced this answer sent". (checked)
- [htmx #3083](https://github.com/bigskysoftware/htmx/issues/3083), closed: "When text is typed while the request is in flight, it is happily overwritten with the new response". A collaborator suggested not replacing the input. The reporter said it "works perfectly." (checked)
- [Turbo #1194](https://github.com/hotwired/turbo/issues/1194): "I don't want ANY of my form element values to be lost." [Turbo #1199](https://github.com/hotwired/turbo/issues/1199): "This causes the `df` to be lost on the input." Settled with `data-turbo-permanent` on focus: "let's go with this as the official solution". A later user: "feels a bit hacky but works." (checked)
- [idiomorph #27](https://github.com/bigskysoftware/idiomorph/issues/27), open since December 2023, 5 thumbs up: "user input should not be reset." (checked)
- [Livewire #9610](https://github.com/livewire/livewire/discussions/9610): "the typed input can be overwritten with stale state from the server." (checked)
- [Datastar #783](https://github.com/starfederation/datastar/issues/783), fixed March 2025: "the input values are cleared after a merge fragment." (checked)
- [symfony/ux #4502](https://github.com/symfony/ux/issues/4502), closed: "The typed query and the focus are lost." (checked)

## Evidence for: two people editing one record

- [BookStack #395](https://github.com/BookStackApp/BookStack/issues/395), 2017 to 2026, 94 thumbs up, the largest signal found: "the most recent person to save just overwrites the other." Many want a lock. One asks for a message "on saving: show that the page was edited and show a diff (like Wikipedia used to do)." BookStack already warns when someone else has started editing. 35 of the comments did not load and were not read. (checked)
- [filebrowser #3278](https://github.com/gtsteffaniak/filebrowser/issues/3278), open, October 2026, about "several admins editing the same JSON config files": "User B, whose tab still held the original content, then saved and overwrote A's changes with no warning." Asks for a server 409 at save time and lists a live banner as an alternative. The owner agreed to a check before saving. (checked)
- [sullam #536](https://github.com/Jalalidin/sullam/issues/536) and [everyfield PR #1632](https://github.com/SebastianGarces/everyfield/pull/1632), December 2026: both now refuse the stale save on the server and show a notice in the form. Found by scripted tests, not user reports; the everyfield page says it was AI-generated. (checked)
- [po-reception PR #10](https://github.com/iYounis2000/po-reception/pull/10), December 2026, AI-generated: sends only the changed fields, and "If you both changed the same field, you get a message. Press Save again to keep yours, or Cancel to keep theirs." The closest match to the idea, built inside the app. (checked)
- [Django forum](https://forum.djangoproject.com/t/django-admin-customization-avoid-overwriting-fields-when-multiple-users-edit-the-same-object/36920), December 2024: someone asks how to avoid it in the admin. The reply suggests one editor at a time, or "at least show a warning if it's already being edited by someone". (checked)

## Evidence against

- The common advice is a version check on the server. [better-simple.com](https://www.better-simple.com/django/2026/12/16/race-conditions-concurrent-edits/): "Every save checks that the stored value is still the current version and then increments the version." (checked)
- The closest existing product has no pull. [django-concurrenflict](https://github.com/frnhr/django-concurrenflict) shows the user what changed, and has 2 stars. (checked)
- Several reporters call it rare. [pueblo-food-map #265](https://github.com/kr8vka0z/pueblo-food-map/issues/265): "Real-world likelihood is very low today." [agendaodonto #525](https://github.com/andreroggeri/agendaodonto/issues/525): "Single-practice app, so rare, but the data is silently lost when it happens." (checked)
- [A Notion engineer on Hacker News](https://news.ycombinator.com/item?id=45276836): "last write wins is fine for mostly-online mostly-realtime collaborative apps", when applied per attribute. (checked)
- No page I read describes a specific incident with a named loss. (checked)

Not covered: Reddit and the Hotwire forum refused access, and Discord servers can't be searched. How often this happens in production is UNKNOWN.

## Has anyone shipped it?

No conflict event in any of them (checked in trackers and docs, plus a search for "conflict" in the shipped code of htmx, Turbo, Datastar, idiomorph, Alpine morph and LiveView). No plan for one found either. Most of what users ask for, keeping the draft, already exists:

| Library | Keeps the draft | Hook to add conflict reporting |
|---|---|---|
| htmx 4 | Focused field always. Unfocused only if the server's value didn't change | `htmx:before:morph:node` |
| Turbo 8.0.23 | Not by default | `turbo:before-morph-element`, cancelable |
| LiveView | Focused field always | UNKNOWN |
| Datastar | Attributes listed in `data-preserve-attr` | UNKNOWN |
| Alpine morph | Yes, in the earlier test in [README.md](README.md) | UNKNOWN |

## The five-line version

`evidence/conflict/recipe.mjs`, Chromium 159, Turbo 8.0.23 and htmx 4.0.2 (checked). The server first sent 1, the user typed 3, and the server then sent 5.

| Setup | Field after update | Other fields updated | Reported |
|---|---|---|---|
| Turbo 8 | 5, draft lost | yes | no |
| Turbo 8 + listener | 3 | yes | yes |
| htmx 4, field focused | 3 | yes | no |
| htmx 4, not focused | 5, draft lost | yes | no |
| htmx 4 + listener, either | 3 | yes | yes |

It has a flaw that also kills it as an addon. If the user submits 3, types 34 while waiting, and the server answers 3, the listener keeps 34 but reports a conflict with the user's own save (checked, both libraries). Telling the two apart needs to know what the request sent, which the swap library knows and Lume doesn't. That is what htmx #4184 asks htmx to do.

Tested on plain text inputs in one form only, not on checkboxes, selects or IME input.

## Lume with this

- lume-js alone: `bindLive()` can bind the markup after a swap, but it adds nothing to conflict detection.
- lume-ssr alone: it could send a version field and refuse stale saves. That is ordinary server code and needs no client library.
- Both together: new server values still don't reach a bound page, as shown in AUDIENCE.md. That is a plainer gap than conflicts.

## What would reopen this

At least three teams already running htmx or Turbo with live-updating forms who say they need the conflict shown before saving, and who tried the five-line listener and found it wasn't enough. Three is a judgment call, not a measured threshold.
