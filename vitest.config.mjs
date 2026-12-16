import { defineConfig } from 'vitest/config';
import { BaseSequencer } from 'vitest/node';
import vue from '@vitejs/plugin-vue';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const r = (p) => path.resolve(fileURLToPath(new URL('.', import.meta.url)), p);

// A git hook (pre-commit, pre-push) exports GIT_DIR, GIT_INDEX_FILE and
// friends. Tests that build throwaway repositories in a temp directory would
// otherwise run git against the repository being pushed. Workers inherit this.
for (const name of Object.keys(process.env)) {
  if (/^GIT_(?:DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|COMMON_DIR|PREFIX|NAMESPACE|QUARANTINE_PATH)$/.test(name)) {
    delete process.env[name];
  }
}

/**
 * Small files like `frontend-build.test.ts` (1.2 KB) and `vite-topology.test.ts`
 * (3.7 KB) are among the longest-running tests; sorting by file size pushes them
 * to the very tail. Pinning known slow files to the front of their own project
 * eliminates tail stalls without crossing project boundaries.
 */
const SLOW_FIRST = [
  'tests/v3/frontend-build.test.ts',
  'src/cli/tests/diff.test.ts',
  'src/cli/tests/guard.test.ts',
  'src/cli/evolution/transition.test.ts',
  'src/cli/tests/add-users-assembly.test.ts',
  'src/cli/tests/context.test.ts',
  'tests/v3/official-features.test.ts',
  'tests/v3/vite-topology.test.ts',
  'src/cli/tests/add-activity-assembly.test.ts',
  'tests/v3/frontend.test.ts',
  'src/features/users/tests/app/browser.test.ts',
  'src/app/tests/live-browser.test.ts',
];

class SlowFirstSequencer extends BaseSequencer {
  async sort(files) {
    const ordered = await super.sort(files);
    const rank = (spec) => {
      const rel = path.relative(process.cwd(), spec.moduleId).split(path.sep).join('/');
      const idx = SLOW_FIRST.indexOf(rel);
      return idx === -1 ? SLOW_FIRST.length : idx;
    };
    return ordered.sort((a, b) => {
      if (a.project.name !== b.project.name) return 0;
      return rank(a) - rank(b);
    });
  }
}

const BROWSER_TESTS = [
  'tests/v3/frontend.test.ts',
  'src/app/router.test.ts',
  'src/app/tests/live-browser.test.ts',
  'src/features/auth/tests/app/browser.test.ts',
  'src/features/auth/tests/client.test.ts',
  'src/features/auth/tests/app/rbac-browser.test.ts',
  'src/features/activity/tests/browser.test.ts',
  'src/features/users/tests/app/browser.test.ts',
];

const INTEGRATION_NODE_TESTS = [
  'src/cli/evolution/transition.test.ts',
  'src/cli/tests/diff.test.ts',
  'src/cli/tests/guard.test.ts',
  'tests/v3/frontend-build.test.ts',
  'tests/v3/vite-topology.test.ts',
];

const INTEGRATION_BROWSER_TESTS = [
  'src/features/users/tests/app/browser.test.ts',
];

const HEAVY_TESTS = [
  'tests/v3/bootstrap-admin.test.ts',
  'tests/v3/database-lifecycle.test.ts',
  'tests/v3/git-hook-env.test.ts',
  'src/cli/evolution/transition-executable.test.ts',
];

const fastOnly = process.env.NARA_TEST_FAST === '1';

export default defineConfig({
  plugins: [vue()],
  test: {
    globals: true,
    // Keep default worker count CPU-friendly on laptops; CI keeps Vitest's default.
    maxWorkers: process.env.CI ? undefined : Math.max(2, Math.floor(os.availableParallelism() / 2)),
    sequence: {
      sequencer: SlowFirstSequencer,
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          isolate: false,
          setupFiles: ['tests/v3/setup.ts'],
          include: ['src/**/*.test.ts', 'tests/v3/**/*.test.ts'],
          exclude: [...BROWSER_TESTS, ...HEAVY_TESTS, ...(fastOnly ? INTEGRATION_NODE_TESTS : [])],
        },
      },
      {
        extends: true,
        test: {
          name: 'browser',
          environment: 'jsdom',
          isolate: false,
          setupFiles: ['tests/v3/setup.ts'],
          include: BROWSER_TESTS,
          exclude: fastOnly ? INTEGRATION_BROWSER_TESTS : [],
        },
      },
      {
        extends: true,
        test: {
          name: 'heavy',
          environment: 'node',
          include: HEAVY_TESTS,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts'],
    },
  },
  resolve: {
    alias: [
      { find: /^@app\/(.+)$/, replacement: r('src/app/$1') },
      { find: /^@features\/(.+)$/, replacement: r('src/features/$1') },
      { find: /^@shared\/(.+)$/, replacement: r('src/shared/$1') },
      { find: /^@\/(.+)$/, replacement: r('src/$1') },
    ],
  },
});
