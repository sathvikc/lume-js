#!/usr/bin/env node

/**
 * Lume.js A/B performance comparison (used by the Perf workflow on PRs).
 *
 * Loads two builds of the library into one Node process — the PR's base
 * (main) and its head — and times the same cases (scripts/bench-cases.js,
 * one or more per public export) against both, interleaved, so machine
 * noise hits both sides equally:
 *
 *   - Every round runs every case once per build. The build order cycles
 *     through every permutation, and every build gets the same warm-up.
 *   - Each case is compared round by round (head time / base time) and the
 *     median of those paired ratios is the reported change, with a
 *     bootstrap 95% confidence interval.
 *   - A third, independent copy of the base build ("A/A") runs alongside.
 *     Its ratio against base is pure noise, so it sets each case's noise
 *     floor: a case is flagged slower or faster only when its whole
 *     interval clears that floor (and at least MIN_EFFECT).
 *   - Cases that count work (effect runs, renders, ...) are compared
 *     exactly; any difference is flagged whatever the timings say.
 *
 * The script reports; it never fails on a slowdown. It exits non-zero only
 * when it cannot run (bad arguments, a build that will not load).
 *
 * Usage:
 *   node --expose-gc scripts/bench-compare.js --base <dist dir> --head <dist dir>
 *        [--rounds 18] [--json out.json] [--md out.md] [--no-aa] [--only id,id]
 *        [--base-label main] [--head-label PR] [--target-ms 30]
 *   npm run bench:compare -- --base ../main/dist --head dist
 *
 * DOM cases run in jsdom, which is much slower than a real browser: read
 * them as relative (base vs head), not as absolute browser timings.
 */

import { JSDOM } from 'jsdom';
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// ── Arguments ────────────────────────────────────────────────────────────────

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? fallback : process.argv[i + 1];
}
const hasFlag = name => process.argv.includes(`--${name}`);

const baseDir = arg('base');
const headDir = arg('head');
const ROUNDS = Number(arg('rounds', 18));
const only = arg('only') ? new Set(arg('only').split(',')) : null;
const jsonOut = arg('json');
const mdOut = arg('md');
const withAA = !hasFlag('no-aa');
const baseLabel = arg('base-label', 'main');
const headLabel = arg('head-label', 'PR');

if (!baseDir || !headDir || !(ROUNDS >= 3)) {
  console.error('Usage: node --expose-gc scripts/bench-compare.js --base <dist> --head <dist> [--rounds N>=3]');
  process.exit(2);
}

// Verdict thresholds. MIN_EFFECT is the smallest change ever flagged; the
// per-case A/A interval can only raise it.
const MIN_EFFECT = 0.05;
const BOOTSTRAP = 2000;

// ── jsdom globals (shared by every build) ────────────────────────────────────

const { window } = new JSDOM('<!DOCTYPE html><body></body>');
for (const key of ['document', 'HTMLElement', 'HTMLTemplateElement', 'Element', 'Node', 'Text', 'DocumentFragment', 'MutationObserver', 'CSS', 'Event']) {
  if (window[key] !== undefined) globalThis[key] = window[key];
}
globalThis.window = window;

const gc = typeof globalThis.gc === 'function' ? globalThis.gc : () => {};

// ── Builds ───────────────────────────────────────────────────────────────────

// The minified CDN files are what ships to the browser, and terser settings
// only reach them (the npm files go through the bundler's minifier), so a
// minifier change that slows the code shows up here. addons.min.mjs imports
// index.min.mjs, so both share one state module; handlers.min.mjs stands alone.
async function loadBuild(dir) {
  const root = pathToFileURL(resolve(dir) + '/');
  const core = await import(new URL('index.min.mjs', root).href);
  const addons = await import(new URL('addons.min.mjs', root).href);
  const handlers = await import(new URL('handlers.min.mjs', root).href);
  return { ...core, ...addons, ...handlers };
}

// The A/A copy must be a separate module instance (its own state module and
// its own JIT feedback), so it is loaded from a copy of the base directory.
let aaTmp = null;
async function loadAA(dir) {
  aaTmp = await mkdtemp(join(tmpdir(), 'lume-aa-'));
  await cp(resolve(dir), aaTmp, { recursive: true });
  return loadBuild(aaTmp);
}

// ── Measurement ──────────────────────────────────────────────────────────────

// Size each case so one sample takes about TARGET_MS on this machine: short
// samples are dominated by timer and scheduler jitter. Every build gets the
// same calibration calls (so the same warm-up), and the slowest sets iters.
const TARGET_MS = Number(arg('target-ms', 30));
async function calibrate(id, builds) {
  let perCall = 0;
  for (const v of builds) {
    const ms = Math.min((await v.measure(v.cases[id], v.lib, 3, gc)).ms, (await v.measure(v.cases[id], v.lib, 3, gc)).ms);
    perCall = Math.max(perCall, ms);
  }
  return Math.max(1, Math.min(5000, Math.ceil(TARGET_MS / Math.max(perCall, 1e-3))));
}

// Every ordering of the builds, cycled through round by round, so each build
// runs first, last and after each other build equally often.
function permutations(xs) {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map(p => [x, ...p]));
}

// ── Statistics ───────────────────────────────────────────────────────────────

function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

// Deterministic PRNG so the same timings always give the same interval.
function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Median of paired ratios with a bootstrap 95% confidence interval.
function ratioStats(num, den) {
  const r = num.map((x, i) => x / den[i]);
  const rand = prng(r.length * 7919);
  const meds = [];
  for (let b = 0; b < BOOTSTRAP; b++) {
    const pick = r.map(() => r[Math.floor(rand() * r.length)]);
    meds.push(median(pick));
  }
  meds.sort((a, b) => a - b);
  return {
    median: median(r),
    lo: meds[Math.floor(BOOTSTRAP * 0.025)],
    hi: meds[Math.ceil(BOOTSTRAP * 0.975) - 1],
  };
}

function verdict(change, aa) {
  const floor = aa ? Math.max(MIN_EFFECT, Math.abs(aa.lo - 1), Math.abs(aa.hi - 1)) : MIN_EFFECT;
  if (change.lo - 1 > floor) return { verdict: 'slower', floor };
  if (1 - change.hi > floor) return { verdict: 'faster', floor };
  return { verdict: 'same', floor };
}

// ── Run ──────────────────────────────────────────────────────────────────────

// Each build gets its own instance of the case code (see bench-cases.js).
async function variant(key, lib) {
  const { CASES: cases, measure } = await import(`./bench-cases.js?build=${key}`);
  return { key, lib, measure, cases: Object.fromEntries(cases.map(c => [c.id, c])) };
}

const variants = [
  await variant('base', await loadBuild(baseDir)),
  await variant('head', await loadBuild(headDir)),
];
if (withAA) variants.push(await variant('aa', await loadAA(baseDir)));
const { CASES: ALL } = await import('./bench-cases.js');
const CASES = only ? ALL.filter(c => only.has(c.id)) : ALL;

const times = Object.fromEntries(CASES.map(c => [c.id, Object.fromEntries(variants.map(v => [v.key, []]))]));
const work = Object.fromEntries(CASES.map(c => [c.id, Object.fromEntries(variants.map(v => [v.key, []]))]));
const errors = {};
const skipped = {};

for (const c of CASES) {
  const missing = variants.filter(v => c.needs.some(n => v.lib[n] === undefined)).map(v => v.key);
  if (missing.length) skipped[c.id] = missing.includes('base') ? `not in ${baseLabel}` : `not in ${headLabel}`;
}

const iters = {};
for (const c of CASES) {
  if (skipped[c.id]) continue;
  try {
    iters[c.id] = await calibrate(c.id, variants);
  } catch (err) {
    errors[c.id] = String(err && err.message || err);
  }
}

const orders = permutations(variants);
const started = performance.now();
for (let round = 0; round < ROUNDS; round++) {
  for (const c of CASES) {
    if (skipped[c.id] || errors[c.id]) continue;
    const order = orders[(round + CASES.indexOf(c)) % orders.length];
    try {
      for (const v of order) {
        const m = await v.measure(v.cases[c.id], v.lib, iters[c.id], gc);
        times[c.id][v.key].push(m.ms);
        if (m.work !== null) work[c.id][v.key].push(m.work);
      }
    } catch (err) {
      errors[c.id] = String(err && err.message || err);
    }
  }
  if (!jsonOut && !mdOut) process.stdout.write(`round ${round + 1}/${ROUNDS}\r`);
}
const seconds = (performance.now() - started) / 1000;
if (aaTmp) await rm(aaTmp, { recursive: true, force: true });

const results = CASES.map(c => {
  const t = times[c.id];
  const row = { id: c.id, name: c.name, group: c.group };
  if (skipped[c.id]) return { ...row, status: 'skipped', reason: skipped[c.id] };
  if (errors[c.id]) return { ...row, status: 'error', reason: errors[c.id] };
  const change = ratioStats(t.head, t.base);
  const aa = withAA ? ratioStats(t.aa, t.base) : null;
  // Work counts are deterministic: any difference beyond rounding means the
  // PR does more (or less) work per call, whatever the timings say.
  const w = work[c.id];
  const counted = c.unit && w.base.length && w.head.length
    ? { unit: c.unit, base: median(w.base), head: median(w.head) }
    : null;
  if (counted) counted.differs = Math.abs(counted.head - counted.base) > Math.max(0.01 * counted.base, 1e-9);
  return {
    ...row,
    status: 'ok',
    iters: iters[c.id],
    baseMs: median(t.base),
    headMs: median(t.head),
    change,
    aa,
    work: counted,
    ...verdict(change, aa),
  };
});

const report = {
  rounds: ROUNDS,
  seconds: Number(seconds.toFixed(1)),
  node: process.version,
  minEffect: MIN_EFFECT,
  baseLabel,
  headLabel,
  results,
};

// ── Output ───────────────────────────────────────────────────────────────────

const fmtMs = ms => (ms < 1 ? `${(ms * 1000).toFixed(0)} µs` : `${ms.toFixed(2)} ms`);
const fmtWork = n => (Number.isInteger(n) ? String(n) : n.toFixed(2));
const pct = x => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1)}%`;
const ICON = { slower: '🔴 slower', faster: '🟢 faster', same: '⚪ within noise' };

function toMarkdown(r) {
  const ok = r.results.filter(x => x.status === 'ok');
  const slower = ok.filter(x => x.verdict === 'slower');
  const faster = ok.filter(x => x.verdict === 'faster');
  const broken = r.results.filter(x => x.status === 'error');
  const otherWork = ok.filter(x => x.work && x.work.differs);

  let md = '## Performance\n\n';
  if (slower.length) {
    md += `🔴 **${slower.length} case${slower.length > 1 ? 's' : ''} slower than ${r.baseLabel}:** ${slower.map(x => `${x.name} (${pct(x.change.median - 1)})`).join(', ')}.\n\n`;
  } else {
    md += `⚪ **No slowdowns beyond noise** across ${ok.length} cases.`;
    md += faster.length ? ` ${faster.length} faster.\n\n` : '\n\n';
  }
  if (otherWork.length) {
    md += `⚠️ **${otherWork.length} case${otherWork.length > 1 ? 's do' : ' does'} a different amount of work:** `;
    md += otherWork.map(x => `${x.name}, ${fmtWork(x.work.base)} → ${fmtWork(x.work.head)} ${x.work.unit} per run`).join('; ');
    md += '. Counts are exact, so this is real whatever the timings say.\n\n';
  }
  if (broken.length) md += `⚠️ ${broken.length} case${broken.length > 1 ? 's' : ''} could not run on one build: see the table.\n\n`;

  md += `| Case | ${r.baseLabel} | ${r.headLabel} | Change (95% range) | Noise | Verdict |\n`;
  md += '|------|-----:|---:|------|-----:|---------|\n';
  let group = null;
  for (const x of r.results) {
    if (x.group !== group) {
      group = x.group;
      md += `| **${group}** | | | | | |\n`;
    }
    if (x.status !== 'ok') {
      md += `| ${x.name} | | | | | ${x.status === 'skipped' ? `⏭️ ${x.reason}` : `⚠️ error: ${x.reason.slice(0, 80).replace(/\|/g, '/')}`} |\n`;
      continue;
    }
    const range = `${pct(x.change.median - 1)} (${pct(x.change.lo - 1)} to ${pct(x.change.hi - 1)})`;
    const extra = x.work && x.work.differs ? ' · ⚠️ work' : '';
    md += `| ${x.name} | ${fmtMs(x.baseMs)} | ${fmtMs(x.headMs)} | ${range} | ±${(x.floor * 100).toFixed(0)}% | ${ICON[x.verdict]}${extra} |\n`;
  }
  md += `\n<sub>Lower is better; times are per operation. ${r.rounds} interleaved rounds, both builds in one process (Node ${r.node}, ${r.seconds}s). `;
  md += `Change is the median of round-by-round ${r.headLabel}/${r.baseLabel} ratios. Noise is the larger of ${Math.round(r.minEffect * 100)}% and the range of an A/A run (a second copy of ${r.baseLabel} against itself); a case is flagged only when its whole range clears it. `;
  md += 'Cases that count work (effect runs, subscriber calls, renders, storage writes) are also compared exactly. ';
  md += 'DOM cases run in jsdom, so compare the two columns rather than reading them as browser speed. This check never blocks a merge.</sub>\n';
  return md;
}

const md = toMarkdown(report);
if (jsonOut) await writeFile(jsonOut, JSON.stringify(report, null, 2));
if (mdOut) await writeFile(mdOut, md);
if (!jsonOut && !mdOut) console.log('\n' + md);
