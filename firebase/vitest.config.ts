import { defineConfig } from 'vitest/config';

// Rules tests share one Firestore emulator and clear it between tests, so files must not
// run in parallel (8 GB machine, one emulator at a time).
export default defineConfig({
  test: {
    dir: 'tests/rules',
    include: ['**/*.test.ts'],
    environment: 'node',
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 60000,
  },
});
