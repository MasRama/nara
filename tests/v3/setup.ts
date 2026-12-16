import path from 'node:path';
import { beforeAll, beforeEach, expect } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.DB_FILE = ':memory:';

if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'scrollTo', { configurable: true, value: () => undefined });
}

const PURE_NODE_FILES = new Set([
  'tests/v3/agent-guidance.test.ts',
  'tests/v3/build-script.test.ts',
  'tests/v3/cli-failure-paths.test.ts',
  'tests/v3/config.test.ts',
  'tests/v3/errors.test.ts',
  'tests/v3/frontend-build.test.ts',
  'tests/v3/frontend.test.ts',
  'tests/v3/official-features.test.ts',
  'tests/v3/removed-stack.test.ts',
  'tests/v3/storage.test.ts',
  'tests/v3/vite-topology.test.ts',
  'src/app/environment.test.ts',
  'src/app/feature-logging.test.ts',
  'src/app/router.test.ts',
  'src/app/tests/navigation.test.ts',
  'src/app/tests/refusal-codes.test.ts',
  'src/app/tests/route-policy.test.ts',
  'src/app/tests/source-rules.test.ts',
  'src/features/activity/tests/browser.test.ts',
  'src/features/activity/tests/catalog.test.ts',
  'src/features/activity/tests/config.test.ts',
  'src/features/auth/tests/client.test.ts',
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
]);

function needsApplicationRuntime(filepath: string | undefined): boolean {
  if (!filepath) return true;
  const relative = path.relative(process.cwd(), filepath).split(path.sep).join('/');
  if (relative.startsWith('src/cli/')) return false;
  return !PURE_NODE_FILES.has(relative);
}

let cachedResetSecurityState: (() => void) | undefined;
let cachedRuntimeLoaded = false;

async function ensureApplicationRuntimeReady(): Promise<void> {
  // Load after test environment assignment so shared config selects :memory:.
  const { getDatabase, migrate } = await import('../../src/shared/database');
  const { resetSecurityState } = await import('../../src/app/server');
  const { syncDeclaredPermissions, syncDeclaredRoles } = await import('../../src/features/auth');
  cachedResetSecurityState = resetSecurityState;
  cachedRuntimeLoaded = true;

  const database = getDatabase();
  const hasLedger = database
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '_nara_migrations'")
    .get();
  if (!hasLedger) {
    migrate();
  } else {
    // Keep file-level database isolation under shared-worker execution (`isolate: false`).
    const tables = database
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name != '_nara_migrations'",
      )
      .all() as Array<{ name: string }>;
    database.pragma('foreign_keys = OFF');
    try {
      for (const table of tables) {
        database.exec(`DELETE FROM "${table.name}"`);
      }
      const hasStat1 = database
        .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'sqlite_stat1'")
        .get();
      if (hasStat1) {
        database.exec('DELETE FROM sqlite_stat1');
        database.exec('ANALYZE sqlite_master');
      }
    } finally {
      database.pragma('foreign_keys = ON');
    }
  }

  // Startup writes the permissions Feature bindings declared, then the roles
  // the application declared; tests do the same.
  syncDeclaredPermissions();
  syncDeclaredRoles();
}

let activeFileNeedsRuntime = false;

beforeAll(async () => {
  activeFileNeedsRuntime = needsApplicationRuntime(expect.getState().testPath);
  if (!activeFileNeedsRuntime) return;
  await ensureApplicationRuntimeReady();
});

beforeEach(() => {
  if (activeFileNeedsRuntime && cachedRuntimeLoaded) {
    cachedResetSecurityState?.();
  }
});
