/**
 * Which documentation versions the site publishes, and how to read each one.
 *
 * - The newest release tag is "latest" and lives at /docs/.
 * - The working tree is "next" (unreleased main) at /docs/next/, unless HEAD
 *   is exactly the latest release tag, in which case it *is* latest.
 * - Every older minor line keeps one entry (its newest patch) at /docs/<minor>/.
 *   Patch releases rarely change docs, so one entry per minor keeps the list short.
 *
 * Releases are read straight from git tags, so the docs for 2.3 are the
 * Markdown that shipped in v2.3.1 — not today's files relabelled.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const STABLE_TAG = /^v(\d+)\.(\d+)\.(\d+)$/;

function git(root, args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function tryGit(root, args) {
  try { return git(root, args).trim(); } catch { return ''; }
}

function compareVersions(a, b) {
  for (let i = 0; i < 3; i++) if (a.parts[i] !== b.parts[i]) return b.parts[i] - a.parts[i];
  return 0;
}

/** Newest stable tag per major.minor, newest first. */
function releaseLines(root) {
  const tags = tryGit(root, ['tag', '--list', 'v*']).split('\n')
    .map(tag => ({ tag, match: STABLE_TAG.exec(tag) }))
    .filter(t => t.match)
    .map(t => ({ tag: t.tag, version: t.tag.slice(1), parts: t.match.slice(1).map(Number) }))
    .filter(t => t.parts[0] >= 1)
    .sort(compareVersions);
  const byMinor = new Map();
  for (const t of tags) {
    const minor = `${t.parts[0]}.${t.parts[1]}`;
    if (!byMinor.has(minor)) byMinor.set(minor, { ...t, minor });
  }
  return [...byMinor.values()];
}

/**
 * Files from the working tree. Paths stay repository-relative ('docs/…'),
 * but docs/ can be read from another folder (docsDir) so a rewritten set of
 * docs can be previewed before it replaces docs/.
 */
function worktreeSource(root, docsDir = 'docs') {
  const onDisk = file => path.join(root, file.replace(/^docs(?=\/|$)/, docsDir));
  return {
    read: file => fs.readFileSync(onDisk(file), 'utf8'),
    exists: file => fs.existsSync(onDisk(file)),
    list(dir) {
      const out = [];
      const walk = rel => {
        for (const entry of fs.readdirSync(onDisk(rel), { withFileTypes: true })) {
          const child = path.posix.join(rel, entry.name);
          if (entry.isDirectory()) walk(child);
          else out.push(child);
        }
      };
      walk(dir);
      return out.sort();
    },
  };
}

function tagSource(root, tag) {
  const files = new Set(tryGit(root, ['ls-tree', '-r', '--name-only', tag]).split('\n').filter(Boolean));
  return {
    read: file => git(root, ['show', `${tag}:${file}`]),
    exists: file => files.has(file),
    list: dir => [...files].filter(f => f.startsWith(dir + '/')).sort(),
  };
}

/**
 * @param {string} root - repository root
 * @param {string} packageVersion - version from package.json
 * @param {object} [options]
 * @param {string} [options.docsDir='docs'] - where the working tree's docs are read from
 * @returns {Array<{id, label, version, ref, kind, prefix, source}>} newest first;
 *   kind is 'next' | 'latest' | 'older'; prefix is the URL path under the site base.
 */
export function collectVersions(root, packageVersion, { docsDir = 'docs' } = {}) {
  const lines = releaseLines(root).filter(line => tagSource(root, line.tag).exists('docs/README.md'));
  const headTags = tryGit(root, ['tag', '--points-at', 'HEAD']).split('\n');
  const versions = [];

  if (!lines.length) {
    console.warn('site: no release tags found (shallow clone?) — publishing the working tree only.');
    return [{ id: 'latest', label: packageVersion, version: packageVersion, ref: 'main', kind: 'latest', prefix: 'docs/', source: worktreeSource(root, docsDir) }];
  }

  const [newest, ...older] = lines;
  if (headTags.includes(newest.tag)) {
    versions.push({ id: newest.minor, label: newest.minor, version: newest.version, ref: newest.tag, kind: 'latest', prefix: 'docs/', source: worktreeSource(root, docsDir) });
  } else {
    versions.push({ id: 'next', label: 'main (unreleased)', version: packageVersion, ref: 'main', kind: 'next', prefix: 'docs/next/', source: worktreeSource(root, docsDir) });
    versions.push({ id: newest.minor, label: newest.minor, version: newest.version, ref: newest.tag, kind: 'latest', prefix: 'docs/', source: tagSource(root, newest.tag) });
  }
  for (const line of older) {
    versions.push({ id: line.minor, label: line.minor, version: line.version, ref: line.tag, kind: 'older', prefix: `docs/${line.minor}/`, source: tagSource(root, line.tag) });
  }
  return versions;
}
