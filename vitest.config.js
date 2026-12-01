import dotenv from 'dotenv';
import { defineConfig } from 'vitest/config';

// Load the test environment into this (main) process before anything else runs.
// No override: a DATABASE_URL exported in your shell wins, and the _test guard then checks it.
// Test workers inherit this env, and `import 'dotenv/config'` in src/config/env.js won't
// override values that are already set, so .env.test beats your dev .env.
dotenv.config({ path: '.env.test', quiet: true });

export default defineConfig({
  test: {
    include: ['tests/**/*.test.js'],
    environment: 'node',
    env: { NODE_ENV: 'test' },
    globalSetup: ['tests/helpers/global-setup.js'],
    // Test files share one database, so they must not run at the same time.
    fileParallelism: false,
    testTimeout: 15_000,
    hookTimeout: 60_000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.js'],
      reporter: ['text', 'html', 'lcov'],
      // A floor, not a target: CI fails if coverage drops below these. Raise them as coverage grows.
      thresholds: { statements: 80, branches: 70, functions: 80, lines: 80 },
    },
  },
});
