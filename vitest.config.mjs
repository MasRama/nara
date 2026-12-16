import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const r = (p) => path.resolve(fileURLToPath(new URL('.', import.meta.url)), p);

const PURE_TESTS = [
  'tests/v3/agent-guidance.test.ts',
  'tests/v3/build-script.test.ts',
  'tests/v3/cli-failure-paths.test.ts',
  'tests/v3/config.test.ts',
  'tests/v3/errors.test.ts',
  'tests/v3/official-features.test.ts',
  'tests/v3/removed-stack.test.ts',
  'tests/v3/storage.test.ts',
  'src/app/environment.test.ts',
  'src/app/feature-logging.test.ts',
  'src/app/tests/navigation.test.ts',
  'src/app/tests/refusal-codes.test.ts',
  'src/app/tests/route-policy.test.ts',
  'src/app/tests/source-rules.test.ts',
  'src/features/activity/tests/catalog.test.ts',
  'src/features/activity/tests/config.test.ts',
  'src/features/auth/tests/config.test.ts',
  'src/features/auth/tests/migrations.test.ts',
  'src/features/health/tests/health.test.ts',
  'src/features/users/tests/host.test.ts',
  'src/features/users/tests/permissions.test.ts',
  'src/shared/database/tests/backup.test.ts',
  'src/shared/database/tests/maintenance.test.ts',
  'src/shared/logging/tests/feature-origin.test.ts',
  'src/shared/realtime/tests/editing.test.ts',
  'src/shared/realtime/tests/hub.test.ts',
  'src/shared/security/tests/route-access.test.ts',
  'src/shared/security/tests/route-policy.test.ts',
  'src/shared/security/tests/validation.test.ts',
];

export default defineConfig({
  plugins: [vue()],
  test: {
    globals: true,
    // Vitest defaults to one worker per core less one, which pins a laptop at
    // 100% for the whole run. Half the cores finishes fast without saturating
    // the machine; CI runners keep the default. `--maxWorkers` still overrides.
    maxWorkers: process.env.CI ? undefined : Math.max(2, Math.floor(os.availableParallelism() / 2)),
    projects: [
      {
        extends: true,
        test: {
          name: 'tooling',
          environment: 'node',
          isolate: false,
          include: ['src/cli/**/*.test.ts'],
          exclude: [
            'src/cli/evolution/transition-executable.test.ts',
            'src/cli/evolution/transition.test.ts',
            'src/cli/tests/diff.test.ts',
            'src/cli/tests/guard.test.ts',
          ],
        },
      },
      {
        extends: true,
        test: {
          name: 'pure',
          environment: 'node',
          include: PURE_TESTS,
        },
      },
      {
        extends: true,
        test: {
          name: 'app',
          environment: 'node',
          isolate: false,
          setupFiles: ['tests/v3/setup.ts'],
          include: [
            'tests/v3/**/*.test.ts',
            'src/app/**/*.test.ts',
            'src/features/**/*.test.ts',
            'src/shared/**/*.test.ts',
          ],
          exclude: [
            ...PURE_TESTS,
            'tests/v3/bootstrap-admin.test.ts',
            'tests/v3/database-lifecycle.test.ts',
            'tests/v3/frontend-build.test.ts',
            'tests/v3/frontend.test.ts',
            'tests/v3/vite-topology.test.ts',
            'src/app/router.test.ts',
            'src/app/tests/live-browser.test.ts',
            'src/features/activity/tests/browser.test.ts',
            'src/features/auth/tests/app/browser.test.ts',
            'src/features/auth/tests/client.test.ts',
            'src/features/auth/tests/app/rbac-browser.test.ts',
            'src/features/users/tests/app/browser.test.ts',
          ],
        },
      },
      {
        extends: true,
        test: {
          name: 'browser',
          environment: 'jsdom',
          setupFiles: ['tests/v3/setup.ts'],
          include: [
            'tests/v3/frontend.test.ts',
            'src/app/router.test.ts',
            'src/app/tests/live-browser.test.ts',
            'src/features/auth/tests/app/browser.test.ts',
            'src/features/auth/tests/client.test.ts',
            'src/features/auth/tests/app/rbac-browser.test.ts',
            'src/features/activity/tests/browser.test.ts',
          ],
        },
      },
      {
        extends: true,
        test: {
          name: 'integration-node',
          environment: 'node',
          isolate: false,
          include: [
            'src/cli/evolution/transition.test.ts',
            'src/cli/tests/diff.test.ts',
            'src/cli/tests/guard.test.ts',
            'tests/v3/frontend-build.test.ts',
            'tests/v3/vite-topology.test.ts',
          ],
        },
      },
      {
        extends: true,
        test: {
          name: 'integration-browser',
          environment: 'jsdom',
          setupFiles: ['tests/v3/setup.ts'],
          include: ['src/features/users/tests/app/browser.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'heavy',
          environment: 'node',
          include: [
            'tests/v3/bootstrap-admin.test.ts',
            'tests/v3/database-lifecycle.test.ts',
            'src/cli/evolution/transition-executable.test.ts',
          ],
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
