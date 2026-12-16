import { defineConfig } from 'vitest/config';

// A git hook (pre-commit, pre-push) exports GIT_DIR, GIT_INDEX_FILE and
// friends. Tests that build throwaway repositories in a temp directory would
// otherwise run git against the repository being pushed. Workers inherit this.
for (const name of Object.keys(process.env)) {
  if (/^GIT_(?:DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|COMMON_DIR|PREFIX|NAMESPACE|QUARANTINE_PATH)$/.test(name)) {
    delete process.env[name];
  }
}

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/integration/**/*.test.ts'],
    testTimeout: 300_000,
    // Setup hooks run a full production build (~7-11 s), which the 10 s default cannot absorb.
    hookTimeout: 300_000,
  },
});
