# What an admission report should tell a developer

**Decision: try a report, not another optimizer.** Existing research can emit native script for a private clone and for an isolated declarative island. It can specialize an existing closed row permutation while retaining Lume. Those successes have different meanings. A single “compiled” result would hide the distinction.

The small [report](admission-report.mjs) deliberately chooses an explicit profile. It checks the entry and markup using the existing validators. It does not create an artifact, ship a fallback or decide that a site is runtime-free.

| Result | What it means to the developer |
| --- | --- |
| `CALLER_CONTRACT_MISSING` | Ownership, graph or fixed-key assumptions are not supplied. Stay with ordinary Lume until established. |
| `SYNTAX_INVALID` | Fix the JavaScript at the indicated source location. |
| `VALIDATION_NOT_ESTABLISHED` | The research check failed. Read its original diagnostic; no candidate can be selected. |
| `STATIC_CANDIDATE_UNVERIFIED` | Static checking produced a candidate; real behavior and host graph still need proof. |
| `PROOF_MISMATCH` | The earlier evidence does not identify this exact input/output. Recheck before relying on it. |
| `PROOF_IDENTITY_MATCHED` | Supplied source, markup and output fingerprints match. This is not verification of the evidence's provenance. |

The profile labels are explicit: native clone and declarative candidates, or retained-runtime permutation. The report never sets `siteRuntimeEliminated` to true. The caller's graph and ownership assertions are not automatically verified. A supplied proof reference is not trusted or fetched. An intentionally fabricated proof identity test demonstrates this limitation: the fingerprints can match without genuine evidence. A production integration would need to own the proof and resolve the complete executable graph; the prior [route study](../route-admission-study/README.md) does that only for pinned actual Docs routes.

## Why not just surface the compiler exception?

The existing research validators throw ordinary errors and sometimes wrap parser/tool errors. Their descriptions help a developer, but they are not stable classifications. Parsing their English strings into permanent codes falsely treats unexpected tool failure as unsupported syntax. This report keeps a broad failure code and the original detail. A true syntax error alone gets a reliable AST source line and column. Future compiler diagnostics should originate at the validator, with dedicated codes and source locations; changing all validators now would be premature.

On an actual search script with a changed key expression, the report gives:

~~~text
VALIDATION_NOT_ESTABLISHED
search-body.js:136: Only direct own item key
~~~

No suggestion to rewrite app ownership to force compilation. On the actual closed search permutation it reports retained runtime, rather than “vanilla.” A merely renamed counter with accepted syntax remains unverified. Same-grammar comment changes and changed output fingerprints invalidate existing evidence even when static eligibility survives.

## Actual evidence, not another generalization claim

The [replay](verify-admission-report.mjs) tests three actual entries from exact public Lume Docs commit `b4a9a137cfdba61e438f6564d6fc5ebfe6cf3027`: the copy enhancement, isolated counter and the existing closed search permutation. It compares their fingerprints to the prior source and generated artifacts, including the corrected permutation checkpoint `6b344d0a5e920719ac1b39d421e57bf06e2f4d41`. The copy input hashes match the earlier clone manifest; the counter uses the exact pinned author markup and previous generated source; search input hashes match the actual corrected browser receipt.

All 25 [recorded cases](admission-result.json) pass, including syntax, reflective/connected code, computed key, missing/invalid/inherited assumptions, stale source/output fingerprints, absent proof and the deliberately renamed check. They test reporting behavior and reuse existing browser evidence; this study did **not** execute another candidate in a browser, measure new performance or prove arbitrary JavaScript. No new grammar, runtime, package API or build system. This is an experimental interface sketch, not a supported compiler.

## Replay

Use the exact corrected [search permutation replay](../search-permutation-study/README.md) directory and its dependencies. After preparing the actual Docs builds and reproducing the corrected receipt, copy both scripts here into that disposable `permutation-study` directory, with its existing `operator.mjs`, `guard-receipt.json.gz` and `permutation.generated.js`:

~~~sh
cp research-base/research/lume-to-vanilla-js/admission-diagnostics-study/*.mjs permutation-study/
(cd permutation-study && node verify-admission-report.mjs)
~~~

The report reads inputs and emits JSON; it writes no compiled artifact. The standalone wrapper depends on the already pinned research tools. Do not expose it as a public compiler feature. Next proof, if warranted, is on a second real adopter and its complete ownership/host graph, not more synthetic acceptance patterns.
