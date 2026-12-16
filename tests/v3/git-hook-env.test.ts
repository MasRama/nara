import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

describe('tests run from a git hook', () => {
  it('keep their throwaway repositories away from the repository running the hook', { timeout: 60_000 }, () => {
    // Stands in for the repository a pre-commit or pre-push hook runs in.
    const hooked = mkdtempSync(path.join(tmpdir(), 'nara-hooked-'));
    directories.push(hooked);
    git(hooked, 'init', '--quiet');
    git(hooked, '-c', 'user.email=owner@example.com', '-c', 'user.name=Owner', 'commit', '--quiet', '--allow-empty', '-m', 'base');
    const head = git(hooked, 'rev-parse', 'HEAD');
    const config = git(hooked, 'config', '--local', '--list');

    const result = spawnSync(
      process.execPath,
      [path.resolve('node_modules/vitest/vitest.mjs'), 'run', '--project', 'node', 'src/cli/architecture/git-materialize.test.ts'],
      {
        cwd: process.cwd(),
        encoding: 'utf8',
        env: {
          ...process.env,
          GIT_DIR: path.join(hooked, '.git'),
          GIT_WORK_TREE: hooked,
          GIT_INDEX_FILE: path.join(hooked, '.git', 'index'),
        },
      },
    );

    expect(result.status, `${result.stdout}\n${result.stderr}`).toBe(0);
    expect(git(hooked, 'rev-parse', 'HEAD')).toBe(head);
    expect(git(hooked, 'config', '--local', '--list')).toBe(config);
  });
});
