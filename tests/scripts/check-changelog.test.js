import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { countWords, findLongEntries } from '../../scripts/check-changelog.js';

const script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../scripts/check-changelog.js');
const changelog = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../CHANGELOG.md');
const words = (n) => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');

describe('countWords', () => {
  it('counts the bullet text without the marker', () => {
    expect(countWords('- **`watch()` gets** the previous value.')).toBe(5);
  });

  it('counts a link by its label, not its URL', () => {
    expect(countWords('- Fixed it. ([#76](https://github.com/sathvikc/lume-js/pull/76))')).toBe(3);
  });

  it('ignores punctuation-only tokens', () => {
    expect(countWords('- a — b | c')).toBe(3);
  });
});

describe('findLongEntries', () => {
  const doc = (body) => `# Changelog\n\nIntro ${words(60)}\n\n## [Unreleased]\n\n${body}\n\n## Links\n\n- ${words(60)}\n`;

  it('passes short entries and skips the intro and non-release sections', () => {
    expect(findLongEntries(doc(`### Fixed\n\n- ${words(40)}`))).toEqual([]);
  });

  it('flags an entry over the limit with its line, release and count', () => {
    const [finding, ...rest] = findLongEntries(doc(`### Fixed\n\n- short one\n- ${words(41)}`));
    expect(rest).toEqual([]);
    expect(finding).toMatchObject({ line: 10, release: 'Unreleased', kind: 'entry', words: 41 });
  });

  it('checks every release, old ones and pre-releases included', () => {
    const md = `## [2.6.0] - 2027-01-01\n\n- ${words(45)}\n\n## [2.0.0-beta.1]\n\n- ${words(45)}\n\n## [0.1.0]\n\n- ${words(45)}`;
    expect(findLongEntries(md).map((f) => f.release)).toEqual(['2.6.0', '2.0.0-beta.1', '0.1.0']);
  });

  it('adds wrapped continuation lines to their entry', () => {
    expect(findLongEntries(doc(`- ${words(30)}\n  ${words(11)}`))[0].words).toBe(41);
  });

  it('counts a Migration line on its own', () => {
    expect(findLongEntries(doc(`- ${words(35)}\n  - Migration: ${words(35)}`))).toEqual([]);
    const long = doc(`- ${words(10)}\n  - **Migration:** ${words(45)}`);
    expect(findLongEntries(long)).toMatchObject([{ kind: 'migration', line: 8 }]);
  });

  it('takes the limit as an option', () => {
    expect(findLongEntries(`## [1.0.0]\n\n- ${words(12)}`, { maxWords: 10 })).toHaveLength(1);
  });

  it('passes on the real CHANGELOG.md', () => {
    expect(findLongEntries(fs.readFileSync(changelog, 'utf8'))).toEqual([]);
  });
});

describe('CLI', () => {
  const run = (content) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lume-changelog-'));
    const file = path.join(dir, 'CHANGELOG.md');
    fs.writeFileSync(file, content);
    const result = spawnSync(process.execPath, [script, file], { encoding: 'utf8' });
    fs.rmSync(dir, { recursive: true, force: true });
    return result;
  };

  it('exits 0 when every entry is short', () => {
    expect(run(`## [Unreleased]\n\n- ${words(20)}\n`).status).toBe(0);
  });

  it('exits 1 and names the line when an entry is too long', () => {
    const result = run(`## [Unreleased]\n\n- ${words(50)}\n`);
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/CHANGELOG\.md:3 \[Unreleased\] entry has 50 words/);
  });
});
