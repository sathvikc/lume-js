## Performance

🔴 **1 case slower than main:** computed: 100k cached reads (+936.5%).

| Case | main | PR | Change (95% range) | Noise | Verdict |
|------|-----:|---:|------|-----:|---------|
| **Core** | | | | | |
| state: create 1k stores | 111 µs | 111 µs | −0.3% (−0.6% to +0.3%) | ±5% | ⚪ within noise |
| state: 1k writes + flush | 25 µs | 25 µs | +0.8% (−0.4% to +1.4%) | ±5% | ⚪ within noise |
| state: 100k reads | 1.51 ms | 1.52 ms | +0.8% (−0.5% to +2.2%) | ±5% | ⚪ within noise |
| $subscribe: 500 notifies | 131 µs | 130 µs | −0.1% (−1.1% to +1.1%) | ±5% | ⚪ within noise |
| withReadObserver: 10k observed reads | 189 µs | 193 µs | +1.1% (−0.5% to +3.5%) | ±5% | ⚪ within noise |
| effect: 500 re-runs | 177 µs | 176 µs | −0.1% (−0.9% to +1.3%) | ±5% | ⚪ within noise |
| effect: 500 re-runs, explicit deps | 149 µs | 149 µs | −0.1% (−1.6% to +1.4%) | ±5% | ⚪ within noise |
| effect: re-run with 1k deps | 53 µs | 53 µs | −1.4% (−5.0% to +1.8%) | ±5% | ⚪ within noise |
| batch: 100 stores, one effect | 29 µs | 29 µs | −0.5% (−4.2% to +4.1%) | ±5% | ⚪ within noise |
| bindDom: first bind, 1k elements | 9.83 ms | 9.87 ms | +1.3% (−2.3% to +5.3%) | ±5% | ⚪ within noise |
| bindDom: update 1k bound values | 451 µs | 449 µs | −0.3% (−2.5% to +4.3%) | ±5% | ⚪ within noise |
| bindDom: 1k two-way input events | 2.00 ms | 1.97 ms | −2.4% (−10.3% to +5.6%) | ±9% | ⚪ within noise |
| **Addons** | | | | | |
| computed: 100k cached reads | 537 µs | 5.47 ms | +936.5% (+920.1% to +958.6%) | ±8% | 🔴 slower |
| computed: 500 recomputes | 187 µs | 100 µs | −46.4% (−46.8% to −45.1%) | ±5% | 🟢 faster |
| watch: 500 changes | 129 µs | 124 µs | −3.6% (−5.8% to −2.8%) | ±5% | ⚪ within noise |
| withPlugins: 10k get + set | 1.57 ms | 1.57 ms | −0.1% (−1.4% to +0.8%) | ±5% | ⚪ within noise |
| debug plugin (logging off): 10k get + set | 1.85 ms | 1.86 ms | −0.7% (−2.1% to +1.5%) | ±5% | ⚪ within noise |
| persist: 500 saved changes | 241 µs | 240 µs | −0.3% (−2.2% to +1.5%) | ±5% | ⚪ within noise |
| hydrateState: read 1k-key payload | 142 µs | 142 µs | +0.2% (−0.1% to +0.4%) | ±5% | ⚪ within noise |
| createCleanupGroup: add + dispose 1k | 70 µs | 69 µs | −1.6% (−2.2% to +0.9%) | ±5% | ⚪ within noise |
| isReactive: 100k checks | 568 µs | 571 µs | +0.6% (−1.3% to +1.4%) | ±5% | ⚪ within noise |
| bindLive: 100 elements swapped in | 2.65 ms | 2.67 ms | +0.6% (−1.7% to +4.8%) | ±5% | ⚪ within noise |
| repeat: create 1k rows | 5.17 ms | 5.30 ms | +0.7% (−6.3% to +6.6%) | ±6% | ⚪ within noise |
| repeat: replace all 1k rows | 6.58 ms | 6.60 ms | +0.6% (−12.4% to +17.5%) | ±14% | ⚪ within noise |
| repeat: update every 10th of 1k | 3.03 ms | 3.05 ms | +0.5% (−2.7% to +6.3%) | ±13% | ⚪ within noise |
| repeat: swap first and last row | 3.02 ms | 3.02 ms | +0.4% (−4.2% to +3.3%) | ±5% | ⚪ within noise |
| **Handlers** | | | | | |
| show: 500 toggles | 460 µs | 455 µs | −1.0% (−1.5% to +0.8%) | ±5% | ⚪ within noise |
| className: 500 changes | 376 µs | 380 µs | +1.9% (−1.7% to +7.3%) | ±7% | ⚪ within noise |
| classToggle: 500 toggles | 531 µs | 533 µs | −0.9% (−2.1% to +0.9%) | ±5% | ⚪ within noise |
| boolAttr: 500 toggles | 511 µs | 513 µs | −0.3% (−2.2% to +1.3%) | ±5% | ⚪ within noise |
| ariaAttr: 500 toggles | 430 µs | 428 µs | −1.1% (−3.0% to +1.9%) | ±5% | ⚪ within noise |
| stringAttr (href): 500 changes | 463 µs | 466 µs | +0.0% (−2.2% to +1.2%) | ±5% | ⚪ within noise |
| on: 500 listener swaps | 231 µs | 225 µs | +0.4% (−4.4% to +3.9%) | ±6% | ⚪ within noise |
| htmlAttrs: first bind, 500 elements | 17.71 ms | 17.70 ms | +0.0% (−2.1% to +1.4%) | ±5% | ⚪ within noise |

<sub>Lower is better; times are per operation. 18 interleaved rounds, both builds in one process (Node v26.7.0, 65.1s). Change is the median of round-by-round PR/main ratios. Noise is the larger of 5% and the range of an A/A run (a second copy of main against itself); a case is flagged only when its whole range clears it. Cases that count work (effect runs, subscriber calls, renders, storage writes) are also compared exactly. DOM cases run in jsdom, so compare the two columns rather than reading them as browser speed. This check never blocks a merge.</sub>
