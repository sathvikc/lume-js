# Lume compiler: decision and next steps

**Recommendation: keep ordinary no-build Lume as the default.** The worthwhile new capability is an optional, verifiable exit path: author normal JavaScript and HTML, ship native code only for proved entries. We have enough evidence for a direction, not a production compiler or an approved v3 architecture.

## Three modes

| Mode | Current position | Next step |
| --- | --- | --- |
| **1. Optimized ordinary** | Conventional bundling and tree shaking give useful retained-runtime output. | Compare actual package and direct-source bundles. Keep the original API and behavior. No new compiler runtime or syntax required. |
| **2. Standalone native JS** | Verified small entries emit native code; an experimental command emits exact reviewed entry patches only. | Prove a complete, meaningful real application entry. No runtime loads or implementation, and no output when the executing graph is unproved. |
| **3. Selective proxy-free** | A private plain scheduler breaks public batches; a Proxy-backed pulse bridge retains Proxy and diverges on tracking/errors. | If approved for v3, investigate direct fixed-record accesses sharing the existing core scheduler and subscription/read engine. Keep the ordinary Proxy wrapper and no-build path. |

Mode 3 is not required for Mode 2 in a closed standalone host. In a mixed host, merely replacing a private store does not remove its dependency on the host's scheduler. Switching from proxies to signals alone proves neither ownership nor scheduling.

## What the reviewed evidence says

| Research | Verified finding |
| --- | --- |
| [Route admission](https://github.com/sathvikc/lume-js/blob/6b8fd2b1bef3fdcba0a67478b549fa9aec61708d/research/lume-to-vanilla-js/route-admission-study/README.md) | Four search-disabled site configurations passed the bounded standalone checks; search-enabled sites did not. |
| [Corrected search permutation](https://github.com/sathvikc/lume-js/blob/6b344d0a5e920719ac1b39d421e57bf06e2f4d41/research/lume-to-vanilla-js/search-permutation-study/README.md) | 80 actual browser contexts. Tested root/body mixed plan saved 2,303 gzip bytes (22.4%) on cold copy and 795 bytes on the complete journey against best ordinary alternatives. Search retains Lume; no repeatable speed win. |
| [Proof-bound entry command](https://github.com/sathvikc/lume-js/blob/1eec8de7eda1a982358a3ef3dbaa851c38238dcf/research/lume-to-vanilla-js/proof-bound-entry-study/README.md) | Four exact entries, eight real browser contexts, 14 no-artifact refusals and no overwrite. [Readable generated patch](https://github.com/sathvikc/lume-js/blob/1eec8de7eda1a982358a3ef3dbaa851c38238dcf/research/lume-to-vanilla-js/proof-bound-entry-study/renamed-meter.patch.json). A fixture registry, not a general compiler or security sandbox. |
| [Public weather baseline and exit contract](https://github.com/sathvikc/lume-js/blob/f132db11a89eeacafa872d3c6eb1e8ce03b4e18e/research/lume-to-vanilla-js/compiler-exit-contract-study/README.md) | 13 checkpoints on unchanged public benchmark code: stale async response, dynamic list identity/removal/cleanup, errors, focus/timer and storage. CDN 2.2.1 differs from lockfile 2.0.1. Not a production adopter or compiled success. |
| [Ambient batch proof](https://github.com/sathvikc/lume-js/blob/7ed12724dc4faa0d43aea92547ae400a2211c114/research/lume-to-vanilla-js/ambient-batch-study/README.md) and [Mode 3 no-go](https://github.com/sathvikc/lume-js/blob/d06733a65a8574877a58d1365d18af5f93f25384/research/lume-to-vanilla-js/mode3-scheduler-study/README.md) | Private module state still shares batch semantics. Bridge and ordinary each allocate one Proxy, changed-write traps remain, and fixture code grows 441→576 gzip bytes with the same runtime. Effect/exception divergence; transient disabled focus varied in ordinary A/A. No performance claim. |

## Staged plan

### A. Expand Mode 2 to a meaningful real entry first

1. Freeze the actual original source, installed runtime and ordinary behavior. Reproduce weather 2.2.1, then separately test ordinary 2.8 compatibility. Keep version-migration differences out of compiler metrics.
2. Prove the executing graph: script/module load order, dynamic/reflective edges, native events, callbacks, timers, ownership, frames/sandbox/CSP, assets and the runtime instance. Refuse unknown edges.
3. Dynamic keyed addition/removal/cleanup is a real gap beyond fixed permutation. Preserve identity, focus, subscriptions, errors and async/host behavior. Do not remove features or split working state merely to pass the compiler.
4. For proved entries only, emit readable native output and exact evidence. Retain the normal runtime explicitly otherwise, with no silent partial “standalone” fallback. Production tooling would need trusted proof provenance and safe output paths, including symlink-parent checks.

### B. Choose a v3 architecture experiment separately

Explore the smallest shared core record/scheduler extraction, not another public global scheduler API. Generated direct accesses should use the same engine as ordinary Proxy state. Prove precise per-key reads/subscriptions, Object.is, no-op writes, nested/throwing batches, sync observations, microtask ordering, reentrant waves, cross-store effect deduplication, error containment and cleanup. Dynamic/escaped/reflected ownership must refuse.

Keep ordinary authored JavaScript and HTML, with no compulsory signals, syntax, build step or store splitting. Retain the current no-build path. Validate the complete existing production test/coverage baseline without manufactured exclusions, then a real characterized consumer. Only adopt a new boundary if it enables a meaningful native path or improves a measured real workload.

## Gates before claiming success

- Exact source, runtime and output hashes; independent review and tests for actual behavior plus refusal/negative controls. Changed graph or proof means no emitted artifact.
- Compare strongest normal package/direct bundle for the same source and runtime version. Record raw/gzip/Brotli, actual cold/warm response and cache journeys, and startup/interaction/memory where meaningful. Local extension/webview startup is not HTTP transfer. Use repeated runs and identical-code A/A for timing; Proxy trap counts are not speed.
- Preserve per-entry decisions, losses and no-go results. Experimental byte thresholds are not product size caps. Framework exit may justify an explicit tradeoff, not an unsupported speed claim.

**My pick:** Stage A before a public compiler promise; consider Stage B when the owner chooses an architecture experiment. No more synthetic grammar expansion for its own sake.

**Approval boundary:** changing Lume.js runtime/core/API, implementing a v3 engine extraction, altering adopter apps, switching reactive semantics, moving/renaming repos, tagging, merging, publishing or deploying require a separate owner decision. This index is research only and approves none of them.
