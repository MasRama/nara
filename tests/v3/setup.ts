process.env.NODE_ENV = 'test';
process.env.DB_FILE = ':memory:';

if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'scrollTo', { configurable: true, value: () => undefined });
}

// Load after test environment assignment so shared config selects :memory:.
const { migrate } = await import('../../src/shared/database');
const { resetSecurityState } = await import('../../src/app/server');
const { syncDeclaredPermissions, syncDeclaredRoles } = await import('../../src/features/auth');
const { beforeEach } = await import('vitest');

const GLOBAL_INIT_KEY = '__nara_test_setup_initialized__';
if (!(globalThis as Record<string, unknown>)[GLOBAL_INIT_KEY]) {
  migrate();
  (globalThis as Record<string, unknown>)[GLOBAL_INIT_KEY] = true;
}
// Startup writes the permissions Feature bindings declared, then the roles
// the application declared; tests do the same.
syncDeclaredPermissions();
syncDeclaredRoles();
beforeEach(() => {
  resetSecurityState();
});
