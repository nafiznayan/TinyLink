// Database helpers for tests. Tests may use Prisma directly: the layer rule (no Prisma outside
// services) applies to src/, not to test setup and assertions.
import env from '../../src/config/env.js';
import prisma from '../../src/config/database.js';
import { assertTestDatabaseUrl } from './test-db-guard.js';

export { prisma };

// R5: every test starts from empty tables. TRUNCATE is much faster than DELETE, and
// RESTART IDENTITY + CASCADE keeps it independent of foreign-key order.
export async function resetDb() {
  // Checked again here (not just in global setup) because this is the function that destroys data.
  assertTestDatabaseUrl(env.databaseUrl);
  await prisma.$executeRaw`TRUNCATE TABLE "Click", "Link", "User" RESTART IDENTITY CASCADE`;
}

export async function disconnectDb() {
  await prisma.$disconnect();
}
