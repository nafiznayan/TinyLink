// Runs once before any test file (Vitest globalSetup).
import { execFileSync } from 'node:child_process';
import path from 'node:path';

import { assertTestDatabaseUrl } from './test-db-guard.js';

export default function setup() {
  // R4: abort before any test can touch data. A throw here stops the whole run.
  assertTestDatabaseUrl(process.env.DATABASE_URL);

  // Bring the test database schema up to date. Prisma is invoked through `node` directly to avoid
  // npx/.cmd shell differences on Windows.
  execFileSync(
    process.execPath,
    [path.resolve('node_modules/prisma/build/index.js'), 'migrate', 'deploy'],
    { stdio: 'inherit', env: process.env }
  );
}
