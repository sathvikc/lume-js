#!/usr/bin/env node

/**
 * Keeps CHANGELOG.md entries short. Every top-level bullet under a release
 * heading (`## [x.y.z]` or `## [Unreleased]`) must stay within MAX_WORDS
 * words; an indented `- Migration:` line is counted on its own, against the
 * same limit. Sections that aren't releases (like a closing Links list) are
 * skipped.
 *
 * Words are counted on the text a reader sees: a markdown link counts its
 * label, not its URL.
 *
 * Usage:
 *   node scripts/check-changelog.js            # check ./CHANGELOG.md
 *   node scripts/check-changelog.js <file>     # check another file
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const MAX_WORDS = 40;

const RELEASE_RE = /^## \[([^\]]+)\]/;
const HEADING_RE = /^#{1,6}\s/;
const TOP_BULLET_RE = /^[-*]\s+/;
const MIGRATION_RE = /^\s+[-*]\s+(\*\*)?Migration:/;
const LINK_RE = /\[([^\]]*)\]\([^)]*\)/g;

export function countWords(text) {
  const visible = text.replace(LINK_RE, '$1').replace(/^\s*[-*]\s+/, '');
  return visible.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

/**
 * Returns one finding per entry over the limit:
 * { line, release, words, kind: 'entry' | 'migration', text }.
 */
export function findLongEntries(markdown, { maxWords = MAX_WORDS } = {}) {
  const findings = [];
  let release = null;
  let current = null;

  const close = () => {
    if (current && current.words > maxWords) findings.push(current);
    current = null;
  };

  markdown.split('\n').forEach((raw, index) => {
    const line = index + 1;
    if (raw.startsWith('## ')) {
      close();
      const releaseMatch = RELEASE_RE.exec(raw);
      release = releaseMatch ? releaseMatch[1] : null;
      return;
    }
    if (!release || HEADING_RE.test(raw) || raw.trim() === '') {
      close();
      return;
    }
    if (TOP_BULLET_RE.test(raw) || MIGRATION_RE.test(raw)) {
      close();
      const kind = MIGRATION_RE.test(raw) ? 'migration' : 'entry';
      current = { line, release, kind, words: countWords(raw), text: raw.trim() };
      return;
    }
    if (current) current.words += countWords(raw);
  });
  close();
  return findings;
}

function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const file = path.resolve(root, process.argv[2] || 'CHANGELOG.md');
  const findings = findLongEntries(fs.readFileSync(file, 'utf8'));
  if (findings.length === 0) {
    console.log(`All CHANGELOG entries are within ${MAX_WORDS} words.`);
    return;
  }
  const rel = path.relative(process.cwd(), file);
  for (const f of findings) {
    const preview = f.text.length > 80 ? `${f.text.slice(0, 77)}...` : f.text;
    console.error(`${rel}:${f.line} [${f.release}] ${f.kind} has ${f.words} words (max ${MAX_WORDS}): ${preview}`);
  }
  console.error(`\n${findings.length} CHANGELOG entr${findings.length === 1 ? 'y is' : 'ies are'} too long. Keep each to one line of about 25 words and put the detail in the PR (see "Writing CHANGELOG entries" in AGENTS.md).`);
  process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
