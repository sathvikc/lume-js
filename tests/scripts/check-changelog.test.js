import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { countWords, findLongEntries, isAfter } from '../../scripts/check-changelog.js';

const script = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../scripts/check-changelog.js');
const words = (n) => Array.from({ length: n }, (_, i) => `w${i}`).join(' ');

describe('isAfter', () => {
  it('compares major, minor and patch', () => {
    expect(isAfter('2.5.1', '2.5.0')).toBe(true);
    expect(isAfter('2.6.0', '2.5.0')).toBe(true);
    expect(isAfter('3.0.0', '2.5.0')).toBe(true);
    expect(isAfter('2.5.0', '2.5.0')).toBe(false);
    expect(isAfter('2.4.9', '2.5.0')).toBe(false);
  });

  it('sorts a pre-release before its own release and after the previous one', () => {
    expect(isAfter('2.6.0-beta.1', '2.5.0')).toBe(true);
    expect(isAfter('2.5.0-beta.1', '2.5.0')).toBe(false);
    expect(isAfter('2.5.0', '2.5.0-beta.1')).toBe(true);
  });

  it('treats anything that is not a version as not after', () => {
    expect(isAfter('next', '2.5.0')).toBe(false);
  });
});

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
  const changelog = (body) => `# Changelog\n\n## [Unreleased]\n\n${body}\n\n## [2.5.0] - 2026-12-17\n\n### Added\n\n- ${words(80)}\n`;

  it('passes short entries and leaves 2.5.0 and older alone', () => {
    expect(findLongEntries(changelog(`### Fixed\n\n- ${words(40)}`))).toEqual([]);
  });

  it('flags an Unreleased entry over the limit with its line and count', () => {
    const [finding, ...rest] = findLongEntries(changelog(`### Fixed\n\n- short one\n- ${words(41)}`));
    expect(rest).toEqual([]);
    expect(finding).toMatchObject({ line: 8, release: 'Unreleased', kind: 'entry', words: 41 });
  });

  it('checks releases after 2.5.0', () => {
    const md = `## [2.6.0] - 2027-01-01\n\n### Changed\n\n- ${words(45)}\n\n## [2.5.0]\n\n- ${words(45)}`;
    expect(findLongEntries(md).map((f) => f.release)).toEqual(['2.6.0']);
  });

  it('adds wrapped continuation lines to their entry', () => {
    expect(findLongEntries(changelog(`- ${words(30)}\n  ${words(11)}`))[0].words).toBe(41);
  });

  it('counts a Migration line on its own', () => {
    const ok = changelog(`- ${words(35)}\n  - Migration: ${words(35)}`);
    expect(findLongEntries(ok)).toEqual([]);
    const long = changelog(`- ${words(10)}\n  - **Migration:** ${words(45)}`);
    expect(findLongEntries(long)).toMatchObject([{ kind: 'migration', line: 6 }]);
  });

  it('takes the limit and baseline as options', () => {
    const md = `## [2.5.0]\n\n- ${words(12)}`;
    expect(findLongEntries(md, { maxWords: 10, since: '2.4.0' })).toHaveLength(1);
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

  it('exits 0 when every checked entry is short', () => {
    expect(run(`## [Unreleased]\n\n- ${words(20)}\n`).status).toBe(0);
  });

  it('exits 1 and names the line when an entry is too long', () => {
    const result = run(`## [Unreleased]\n\n- ${words(50)}\n`);
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/CHANGELOG\.md:3 \[Unreleased\] entry has 50 words/);
  });
});
