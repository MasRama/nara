import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const projectRoot = process.cwd();

/**
 * AGENTS.md holds only the judgment calls `npm run check` cannot make. An
 * ablation run on two real tasks found no measurable gain from more text
 * (full docs, domain docs, and this file all scored the same), so a rule
 * that can be checked becomes a test instead of a longer file.
 */
const AGENTS_MD_BUDGET_BYTES = 2048;

/** Documentation shipped in the repository: root files, docs/, the package README. */
function documentationFiles(): string[] {
  const root = readdirSync(projectRoot).filter((file) => file.endsWith('.md'));
  const docs = existsSync(path.join(projectRoot, 'docs'))
    ? readdirSync(path.join(projectRoot, 'docs'))
        .filter((file) => file.endsWith('.md'))
        .map((file) => path.join('docs', file))
    : [];
  return [...root, ...docs, path.join('packages', 'nara', 'README.md')]
    .map((file) => path.join(projectRoot, file))
    .filter((file) => existsSync(file) && statSync(file).isFile());
}

describe('agent guidance', () => {
  it('keeps agent guidance in one short root file', () => {
    expect(existsSync(path.join(projectRoot, '.agents'))).toBe(false);
    const agents = path.join(projectRoot, 'AGENTS.md');
    expect(existsSync(agents)).toBe(true);
    const size = statSync(agents).size;
    expect(size, `AGENTS.md is ${size} bytes; turn a checkable rule into a test instead of adding prose`).toBeLessThanOrEqual(
      AGENTS_MD_BUDGET_BYTES,
    );
  });

  it('keeps obsolete rewrite material out of the active tree', () => {
    expect(existsSync(path.join(projectRoot, 'docs', 'archive'))).toBe(false);
    expect(existsSync(path.join(projectRoot, 'TODO.md'))).toBe(false);
    expect(existsSync(path.join(projectRoot, 'V3_SPEC.md'))).toBe(false);

    const stale = [
      '@inertiajs/',
      'res.inertia',
      '$state(',
      '$derived(',
      'bits-ui',
      'routes/web.ts',
      'app/handlers',
      'app/queries',
      'app/services',
      'resources/Pages',
      'docs/archive',
    ];
    const content = readFileSync(path.join(projectRoot, 'AGENTS.md'), 'utf-8');
    for (const pattern of stale) {
      expect(content, `AGENTS.md contains stale guidance: ${pattern}`).not.toContain(pattern);
    }
  });

  it('resolves every relative link in the documentation', () => {
    // The package README links files that stage:package copies beside it.
    const repositoryDocs = documentationFiles().filter((file) => !file.startsWith(path.join(projectRoot, 'packages')));
    for (const file of repositoryDocs) {
      const relative = path.relative(projectRoot, file);
      const content = readFileSync(file, 'utf-8');
      for (const match of content.matchAll(/\]\((\.{1,2}\/[^)\s]+)\)/g)) {
        const target = match[1].split('#')[0];
        expect(existsSync(path.resolve(path.dirname(file), target)), `${relative} links to missing ${target}`).toBe(true);
      }
    }
  });

  it('references only npm scripts that exist', () => {
    const manifest = JSON.parse(readFileSync(path.join(projectRoot, 'package.json'), 'utf-8')) as {
      scripts?: Record<string, string>;
    };
    const scripts = new Set(Object.keys(manifest.scripts ?? {}));

    for (const file of documentationFiles()) {
      const content = readFileSync(file, 'utf-8');
      for (const match of content.matchAll(/npm run ([a-z0-9:.-]+)/gi)) {
        expect(scripts.has(match[1]), `${path.relative(projectRoot, file)} references missing npm script ${match[1]}`).toBe(
          true,
        );
      }
    }
  });
});
