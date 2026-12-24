## Performance

🔴 **6 cases slower than main:** state: 1k writes + flush (+9.5%), $subscribe: 500 notifies (+7.6%), effect: 500 re-runs (+25.5%), effect: 500 re-runs, explicit deps (+56.6%), effect: re-run with 1k deps (+17.2%), computed: 100k cached reads (+54.5%).

| Case | main | PR | Change (95% range) | Noise | Verdict |
|------|-----:|---:|------|-----:|---------|
| **Core** | | | | | |
| state: create 1k stores | 109 µs | 109 µs | −0.4% (−0.8% to −0.1%) | ±5% | ⚪ within noise |
| state: 1k writes + flush | 24 µs | 26 µs | +9.5% (+8.2% to +10.6%) | ±5% | 🔴 slower |
| state: 100k reads | 1.48 ms | 1.49 ms | −0.2% (−0.5% to +0.3%) | ±5% | ⚪ within noise |
| $subscribe: 500 notifies | 125 µs | 135 µs | +7.6% (+6.7% to +8.7%) | ±5% | 🔴 slower |
| withReadObserver: 10k observed reads | 188 µs | 188 µs | −0.3% (−0.9% to +1.1%) | ±5% | ⚪ within noise |
| effect: 500 re-runs | 175 µs | 219 µs | +25.5% (+24.5% to +26.9%) | ±5% | 🔴 slower |
| effect: 500 re-runs, explicit deps | 162 µs | 254 µs | +56.6% (+54.8% to +58.9%) | ±5% | 🔴 slower |
| effect: re-run with 1k deps | 52 µs | 60 µs | +17.2% (+14.3% to +18.7%) | ±5% | 🔴 slower |
| batch: 100 stores, one effect | 28 µs | 29 µs | +2.7% (−0.4% to +5.9%) | ±5% | ⚪ within noise |
| bindDom: first bind, 1k elements | 9.42 ms | 9.26 ms | −1.4% (−2.4% to +0.2%) | ±5% | ⚪ within noise |
| bindDom: update 1k bound values | 438 µs | 436 µs | −0.6% (−1.9% to +0.5%) | ±5% | ⚪ within noise |
| bindDom: 1k two-way input events | 1.95 ms | 1.92 ms | −1.2% (−4.9% to +5.9%) | ±8% | ⚪ within noise |
| **Addons** | | | | | |
| computed: 100k cached reads | 524 µs | 806 µs | +54.5% (+50.9% to +57.1%) | ±5% | 🔴 slower |
| computed: 500 recomputes | 185 µs | 116 µs | −37.9% (−38.8% to −36.8%) | ±5% | 🟢 faster |
| watch: 500 changes | 127 µs | 132 µs | +3.7% (+2.6% to +5.4%) | ±5% | ⚪ within noise |
| withPlugins: 10k get + set | 1.54 ms | 1.57 ms | +1.8% (+1.6% to +2.5%) | ±5% | ⚪ within noise |
| debug plugin (logging off): 10k get + set | 1.85 ms | 1.89 ms | +2.0% (−0.3% to +3.8%) | ±5% | ⚪ within noise |
| persist: 500 saved changes | 235 µs | 239 µs | +1.7% (+1.1% to +2.8%) | ±5% | ⚪ within noise |
| hydrateState: read 1k-key payload | 139 µs | 140 µs | +0.1% (−0.2% to +0.3%) | ±5% | ⚪ within noise |
| createCleanupGroup: add + dispose 1k | 67 µs | 70 µs | +4.3% (+3.5% to +5.1%) | ±5% | ⚪ within noise |
| isReactive: 100k checks | 568 µs | 568 µs | +0.5% (−0.6% to +1.5%) | ±5% | ⚪ within noise |
| bindLive: 100 elements swapped in | 2.56 ms | 2.54 ms | −0.2% (−1.8% to +2.2%) | ±5% | ⚪ within noise |
| repeat: create 1k rows | 4.55 ms | 4.73 ms | +2.3% (−6.3% to +10.4%) | ±12% | ⚪ within noise |
| repeat: replace all 1k rows | 6.78 ms | 6.81 ms | +1.1% (−6.0% to +7.3%) | ±9% | ⚪ within noise |
| repeat: update every 10th of 1k | 2.70 ms | 2.72 ms | +1.5% (−1.2% to +2.7%) | ±5% | ⚪ within noise |
| repeat: swap first and last row | 2.76 ms | 2.84 ms | +2.6% (−1.8% to +4.7%) | ±5% | ⚪ within noise |
| **Handlers** | | | | | |
| show: 500 toggles | 431 µs | 423 µs | −1.2% (−3.7% to −0.7%) | ±5% | ⚪ within noise |
| className: 500 changes | 351 µs | 346 µs | −1.8% (−3.0% to +0.1%) | ±5% | ⚪ within noise |
| classToggle: 500 toggles | 497 µs | 488 µs | −2.2% (−3.0% to −1.0%) | ±5% | ⚪ within noise |
| boolAttr: 500 toggles | 491 µs | 483 µs | −1.5% (−2.2% to −0.3%) | ±5% | ⚪ within noise |
| ariaAttr: 500 toggles | 393 µs | 388 µs | −1.5% (−4.7% to +3.5%) | ±5% | ⚪ within noise |
| stringAttr (href): 500 changes | 442 µs | 433 µs | −1.9% (−2.9% to −0.6%) | ±5% | ⚪ within noise |
| on: 500 listener swaps | 218 µs | 214 µs | −0.5% (−4.6% to +3.0%) | ±6% | ⚪ within noise |
| htmlAttrs: first bind, 500 elements | 17.37 ms | 17.36 ms | +0.1% (−1.5% to +0.8%) | ±5% | ⚪ within noise |

<sub>Lower is better; times are per operation. 18 interleaved rounds, both builds in one process (Node v26.7.0, 64.7s). Change is the median of round-by-round PR/main ratios. Noise is the larger of 5% and the range of an A/A run (a second copy of main against itself); a case is flagged only when its whole range clears it. Cases that count work (effect runs, subscriber calls, renders, storage writes) are also compared exactly. DOM cases run in jsdom, so compare the two columns rather than reading them as browser speed. This check never blocks a merge.</sub>
