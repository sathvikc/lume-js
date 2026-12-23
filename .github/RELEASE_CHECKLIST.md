# Release Checklist

Use this for every npm publish — patch, minor, or major. Work top to bottom; don't skip steps.

`main` is protected — all release work lands via PR, never a direct push. npm publish is **not** triggered by merging to `main`; it only fires when a GitHub Release is published (`.github/workflows/publish.yml`, `on: release: types: [published]`). The docs site (`.github/workflows/gh-pages.yml`) redeploys on every push to `main` and again when a release is published. A push to `main` publishes the working tree's docs as "main (unreleased)" at `/docs/next/`; the default `/docs/` pages are built from the newest release tag. Publishing the GitHub Release rebuilds the site from the new tag, which makes its docs the default.

---

## 1. Pre-release — branch and PR

- [ ] Release work (version bump, changelog, any accompanying doc/site fixes) happens on a branch, not directly on `main`
- [ ] Branch is up to date with `main`: `git fetch && git status`
- [ ] No uncommitted changes: `git status`
- [ ] All CI checks green on the PR (tests, typecheck, lint, complexity, size, agent-docs)

---

## 2. Version bump

Decide the version bump following [SemVer](https://semver.org/):

| Change | Version |
|--------|---------|
| Breaking API change, removed feature | MAJOR (`X.0.0`) |
| New feature, new addon/handler (backward-compatible) | MINOR (`0.X.0`) |
| Bug fix, performance fix, docs (no API change) | PATCH (`0.0.X`) |

```bash
# In package.json — bump "version" manually, or:
npm version patch   # 2.1.0 → 2.1.1
npm version minor   # 2.1.0 → 2.2.0
npm version major   # 2.1.0 → 3.0.0
```

> `npm version` creates a commit and tag automatically. If you prefer manual control, edit `package.json` directly and create the tag in step 8 (after merge, not before).

---

## 3. CHANGELOG.md

- [ ] Rename `## [Unreleased]` to the new version and add an empty `## [Unreleased]` above it:

```markdown
## [Unreleased]

## [X.Y.Z] - YYYY-MM-DD

### Added
- **Lead naming the change** what it means for users. ([#NN](https://github.com/sathvikc/lume-js/pull/NN))

### Changed
- **Breaking: lead** what changed. ([#NN](https://github.com/sathvikc/lume-js/pull/NN))
  - Migration: exactly what to change in user code.
```

Use only the sections that have entries, in this order: Added, Changed, Deprecated, Removed, Fixed, Security, Documentation. Write every entry to the rules in [AGENTS.md](../AGENTS.md#writing-changelog-entries); `npm run changelog:check` fails on any entry over 40 words.

Use `git log --oneline vPREV..HEAD` to check that every user-observable commit has an entry.

---

## 4. Sync docs (facts + agent bundles)

`README.md` badges, `docs/README.md`'s version/size line, browser-support tables, and the `llms.txt` / `llms-full.txt` agent bundles are all generated from `package.json` and the built `dist/` — never hand-edit them.

```bash
npm run docs:sync
```

This rebuilds `dist/`, regenerates `docs/metrics.json` (version, gzipped sizes, test count), rewrites every `<!-- lume:* -->` marker region (README badges, hero line, entry table, `docs/README.md`'s version line, browser tables, nav footers, …), and regenerates `llms.txt` / `llms-full.txt`.

- [ ] `npm run docs:sync` run after the version bump (step 2) and CHANGELOG entry (step 3)
- [ ] Every "after X.Y.Z" note in the docs reworded to name this release, such as "Added in 2.5.0". `docs:sync` and `docs:check` fail until they are.
- [ ] `git diff` reviewed — only expected files changed (marker regions, `docs/metrics.json`, `llms.txt`, `llms-full.txt`)

> The docs **site** (`site/build.js`) reads the version and sizes on its home page from the latest release tag's `docs/metrics.json`, and builds the version picker from the release tags. Nothing in `site/` needs editing for a release; don't hardcode a version or size there.

**Not optional after a version bump:** the version and size figures baked into these files come from `package.json` and `dist/`, so bumping the version in step 2 makes them stale — the CI `agent-docs` job (`npm run docs:check`) fails the PR until `npm run docs:sync` is re-run. Commit the regenerated files with the release commit (step 6).

---

## 5. Build and validate

```bash
npm run validate
# Runs: build → size check → complexity → lint → typecheck → coverage → docs check
```

All steps must pass. If coverage drops from 100%, add tests before proceeding.

---

## 6. Commit release changes

```bash
git add package.json package-lock.json CHANGELOG.md README.md docs/README.md docs/metrics.json llms.txt llms-full.txt
git commit -m "chore(release): prepare vX.Y.Z"
```

Bundle this with any accompanying doc/nav/site fixes discovered while preparing the release, in the **same PR** — don't split "release commit" and "doc fixes" across two PRs. If they land separately, `main` sits mid-merge with the new version number but stale docs, and the gh-pages site redeploys that inconsistent state the moment the first PR merges (it deploys on every push to `main`, not just release-tagged ones).

---

## 7. Open PR, get it merged

- [ ] Open the PR against `main`
- [ ] CI green (`ci.yml` runs on PR)
- [ ] Merge

Merging triggers `gh-pages.yml`: the release's docs appear as "main (unreleased)" at `/docs/next/` until the release is published in step 9.

- [ ] Actions tab — `Deploy GitHub Pages` workflow completed
- [ ] Spot-check `https://sathvikc.github.io/lume-js/docs/next/`

Nothing is published to npm yet at this point — that's intentional.

---

## 8. Tag the release

From an up-to-date `main` (after the merge above, not before):

```bash
git checkout main && git pull
git tag vX.Y.Z
git push origin vX.Y.Z
```

> If you used `npm version` in step 2, the tag already exists on your branch — after the PR merges, re-tag the actual merge commit on `main` instead of pushing the branch's tag, unless the merge was a fast-forward.

---

## 9. Publish to npm — via GitHub Release, not manually

- [ ] Go to GitHub → Releases → Draft a new release
- [ ] Tag: `vX.Y.Z` (the tag you just pushed)
- [ ] Title: `vX.Y.Z` (the tag on its own, without "Lume.js")
- [ ] Body: use `.github/RELEASE_TEMPLATE.md` as a starting point
- [ ] Publish release

Publishing the release fires `.github/workflows/publish.yml` (`on: release: types: [published]`), which re-runs `npm run validate` in CI and then `npm publish --provenance` — using the `NPM_TOKEN` secret, not your local npm login, and attaching a provenance attestation that links the package to this workflow run. **Don't run `npm publish` locally as the primary path** — it bypasses the CI validate gate and risks a double-publish (npm rejects the second attempt, but it's a confusing failure to debug).

Local `npm publish --dry-run` is still useful *before* tagging, to sanity-check what would ship. A local `npm publish` is a legitimate fallback only if the Action itself fails after you've already confirmed the dry run and validate are clean.

---

## 10. Verify npm + CDN propagation

- [ ] Check the Actions tab — `Publish to npm` workflow completed
- [ ] Check the Actions tab — `Deploy GitHub Pages` ran for the release, and `https://sathvikc.github.io/lume-js/` shows the new version on the home page and in the version picker
- [ ] `npm view lume-js version` shows `X.Y.Z`

Wait ~5 minutes, then confirm:

- [ ] `https://cdn.jsdelivr.net/npm/lume-js@X.Y.Z/dist/index.mjs` resolves
- [ ] `https://unpkg.com/lume-js@X.Y.Z/dist/lume.global.js` resolves
- [ ] `https://cdn.jsdelivr.net/npm/lume-js@X.Y.Z/dist/addons.mjs` resolves
- [ ] `https://cdn.jsdelivr.net/npm/lume-js@X.Y.Z/dist/state.min.mjs` resolves (universal core)

---

## 11. Framework benchmarks (if applicable)

If this release affects observable performance, bundle size, or public API:

1. Wait for npm + CDN propagation (step 10) — the benchmark app pulls from the CDN, not a local build
2. Update the benchmark app's `lume-js` import to `@X.Y.Z`
3. Re-run the full benchmark suite
4. Update `summary.json` and `frameworks.json`
5. Commit: `chore(bench): update Lume.js to vX.Y.Z`

---

## Post-release

- [ ] Announce in relevant channels if a notable release
- [ ] Update any open issues that were resolved by this release
- [ ] If there are pre-release tags (`alpha`, `beta`, `rc`) on npm, deprecate them: `npm deprecate lume-js@X.Y.Z-beta.1 "Use vX.Y.Z"`
- [ ] Check for stale dist-tags pointing at old pre-releases (`npm dist-tag ls lume-js`) — remove or re-point them (`npm dist-tag rm lume-js next`); a stale `next` tag once served a year-old alpha to everyone following the install docs
