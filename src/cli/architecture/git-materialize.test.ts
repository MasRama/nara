import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DiffGitError, materializeRef, removeTempDir } from './git-materialize';

const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function initRepo(): string {
  const directory = mkdtempSync(path.join(os.tmpdir(), 'nara-materialize-'));
  directories.push(directory);
  git(directory, 'init');
  git(directory, 'config', 'user.email', 'nara-materialize@example.com');
  git(directory, 'config', 'user.name', 'nara materialize');
  return directory;
}

describe('git-materialize', () => {
  it('materializes text, empty, binary, nested, and space-named blobs faithfully', () => {
    const repo = initRepo();
    const binary = Buffer.from([0x00, 0x0a, 0xff, 0x10, 0x0d, 0x0a, 0x89, 0x50, 0x4e, 0x47]);

    mkdirSync(path.join(repo, 'src/features/billing'), { recursive: true });
    mkdirSync(path.join(repo, 'assets/nested dir'), { recursive: true });
    writeFileSync(path.join(repo, 'src/features/billing/index.ts'), 'export const billing = 1;\n');
    writeFileSync(path.join(repo, 'src/features/billing/empty.ts'), '');
    writeFileSync(path.join(repo, 'assets/nested dir/blob file.bin'), binary);

    git(repo, 'add', '-A');
    git(repo, 'commit', '-m', 'initial');

    const materialized = materializeRef('HEAD', repo);
    directories.push(materialized);

    expect(readFileSync(path.join(materialized, 'src/features/billing/index.ts'), 'utf8')).toBe(
      'export const billing = 1;\n',
    );
    expect(readFileSync(path.join(materialized, 'src/features/billing/empty.ts'))).toEqual(Buffer.alloc(0));
    expect(readFileSync(path.join(materialized, 'assets/nested dir/blob file.bin'))).toEqual(binary);

    removeTempDir(materialized);
  });

  it('rejects an unknown Git ref with DiffGitError', () => {
    const repo = initRepo();
    writeFileSync(path.join(repo, 'README.md'), 'hello\n');
    git(repo, 'add', '-A');
    git(repo, 'commit', '-m', 'initial');

    expect(() => materializeRef('refs/heads/does-not-exist', repo)).toThrow(DiffGitError);
  });
});
