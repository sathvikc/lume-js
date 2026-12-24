## Performance

🔴 **2 cases slower than main:** computed: 100k cached reads (+900.0%), computed: 500 recomputes (+33.2%).

| Case | main | PR | Change (95% range) | Noise | Verdict |
|------|-----:|---:|------|-----:|---------|
| **Core** | | | | | |
| state: create 1k stores | 109 µs | 109 µs | −0.3% (−1.1% to +0.6%) | ±5% | ⚪ within noise |
| state: 1k writes + flush | 25 µs | 25 µs | −0.4% (−1.0% to +0.5%) | ±5% | ⚪ within noise |
| state: 100k reads | 1.49 ms | 1.48 ms | −0.1% (−0.7% to +0.4%) | ±5% | ⚪ within noise |
| $subscribe: 500 notifies | 123 µs | 123 µs | +0.1% (−1.0% to +1.4%) | ±5% | ⚪ within noise |
| withReadObserver: 10k observed reads | 185 µs | 186 µs | +0.5% (−1.2% to +1.5%) | ±5% | ⚪ within noise |
| effect: 500 re-runs | 173 µs | 173 µs | +0.5% (−0.3% to +1.8%) | ±5% | ⚪ within noise |
| effect: 500 re-runs, explicit deps | 149 µs | 149 µs | +0.8% (−1.2% to +1.4%) | ±5% | ⚪ within noise |
| effect: re-run with 1k deps | 53 µs | 52 µs | −2.3% (−3.4% to −0.8%) | ±5% | ⚪ within noise |
| batch: 100 stores, one effect | 29 µs | 29 µs | −0.1% (−3.1% to +3.5%) | ±5% | ⚪ within noise |
| bindDom: first bind, 1k elements | 9.28 ms | 9.26 ms | −1.3% (−2.6% to +1.1%) | ±5% | ⚪ within noise |
| bindDom: update 1k bound values | 436 µs | 439 µs | +0.5% (−0.9% to +1.4%) | ±5% | ⚪ within noise |
| bindDom: 1k two-way input events | 2.00 ms | 1.99 ms | +1.2% (−7.0% to +7.1%) | ±5% | ⚪ within noise |
| **Addons** | | | | | |
| computed: 100k cached reads | 538 µs | 5.41 ms | +900.0% (+868.9% to +936.3%) | ±5% | 🔴 slower |
| computed: 500 recomputes | 197 µs | 263 µs | +33.2% (+32.3% to +34.4%) | ±5% | 🔴 slower |
| watch: 500 changes | 131 µs | 131 µs | −0.3% (−3.5% to +1.4%) | ±5% | ⚪ within noise |
| withPlugins: 10k get + set | 1.56 ms | 1.56 ms | +0.3% (+0.1% to +0.9%) | ±5% | ⚪ within noise |
| debug plugin (logging off): 10k get + set | 1.89 ms | 1.90 ms | +0.2% (−1.2% to +0.9%) | ±5% | ⚪ within noise |
| persist: 500 saved changes | 243 µs | 244 µs | −0.1% (−2.4% to +1.5%) | ±5% | ⚪ within noise |
| hydrateState: read 1k-key payload | 146 µs | 146 µs | +0.0% (−0.4% to +0.5%) | ±5% | ⚪ within noise |
| createCleanupGroup: add + dispose 1k | 71 µs | 71 µs | −0.9% (−1.8% to +0.4%) | ±5% | ⚪ within noise |
| isReactive: 100k checks | 570 µs | 566 µs | +0.1% (−2.0% to +3.9%) | ±5% | ⚪ within noise |
| bindLive: 100 elements swapped in | 2.64 ms | 2.65 ms | +0.4% (−2.0% to +2.7%) | ±5% | ⚪ within noise |
| repeat: create 1k rows | 4.93 ms | 4.98 ms | +1.2% (−3.9% to +7.3%) | ±5% | ⚪ within noise |
| repeat: replace all 1k rows | 7.22 ms | 7.15 ms | −7.1% (−12.7% to +9.6%) | ±16% | ⚪ within noise |
| repeat: update every 10th of 1k | 2.77 ms | 2.78 ms | +2.1% (−3.4% to +4.7%) | ±9% | ⚪ within noise |
| repeat: swap first and last row | 2.81 ms | 2.80 ms | −0.4% (−3.8% to +1.5%) | ±5% | ⚪ within noise |
| **Handlers** | | | | | |
| show: 500 toggles | 453 µs | 454 µs | +0.0% (−1.2% to +1.6%) | ±5% | ⚪ within noise |
| className: 500 changes | 367 µs | 372 µs | +0.8% (−0.4% to +2.4%) | ±5% | ⚪ within noise |
| classToggle: 500 toggles | 516 µs | 515 µs | −0.7% (−2.4% to +2.8%) | ±5% | ⚪ within noise |
| boolAttr: 500 toggles | 496 µs | 499 µs | +0.1% (−3.7% to +3.3%) | ±5% | ⚪ within noise |
| ariaAttr: 500 toggles | 412 µs | 413 µs | −0.7% (−2.3% to +2.4%) | ±5% | ⚪ within noise |
| stringAttr (href): 500 changes | 466 µs | 468 µs | +1.0% (−2.4% to +3.3%) | ±5% | ⚪ within noise |
| on: 500 listener swaps | 217 µs | 218 µs | −0.1% (−7.4% to +7.3%) | ±7% | ⚪ within noise |
| htmlAttrs: first bind, 500 elements | 17.79 ms | 17.69 ms | +0.3% (−1.3% to +1.5%) | ±5% | ⚪ within noise |

<sub>Lower is better; times are per operation. 18 interleaved rounds, both builds in one process (Node v26.7.0, 64.2s). Change is the median of round-by-round PR/main ratios. Noise is the larger of 5% and the range of an A/A run (a second copy of main against itself); a case is flagged only when its whole range clears it. Cases that count work (effect runs, subscriber calls, renders, storage writes) are also compared exactly. DOM cases run in jsdom, so compare the two columns rather than reading them as browser speed. This check never blocks a merge.</sub>
