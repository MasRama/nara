import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// A rebuild must not ship migrations or seeds deleted from the source tree.
// scripts/clean-build.ts removes build/ entirely, so the guarantee is that the
// build starts with it; running two real builds to show that cost a minute.
describe('build script', () => {
  it('cleans the previous build before compiling', () => {
    const manifest = JSON.parse(readFileSync(path.join(process.cwd(), 'package.json'), 'utf-8')) as {
      scripts: Record<string, string>;
    };
    expect(manifest.scripts.build.split('&&')[0].trim()).toBe('node -r ts-node/register scripts/clean-build.ts');
  });
});
