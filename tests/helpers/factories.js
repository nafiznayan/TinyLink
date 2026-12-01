// Test data factories. They create rows directly through Prisma (fast, and no dependency on the
// endpoints under test), except `loginAs`, which logs in through the real API like a client would.
//
// Login rate-limit budget: POST /auth/login allows 20 requests per 15 minutes per IP. Vitest gives
// every test FILE a fresh module graph, so the in-memory limiter starts at zero in each file.
// Keep each file under 20 logins, or call `resetLoginRateLimit()` in the file's beforeEach.
// That uses the limiter's public API, so no test-only code is needed in src/.
import bcrypt from 'bcrypt';
import request from 'supertest';

import app from '../../src/app.js';
import { authRateLimiter, registerRateLimiter } from '../../src/common/middleware/rateLimiter.js';
import { generateShortCode } from '../../src/common/utils/short-code.js';
import { prisma } from './db.js';

// Supertest connects over loopback; express-rate-limit keys IPv4-mapped "::ffff:127.0.0.1" as "127.0.0.1".
// Resets both auth limiters (login and register) for the test client.
export async function resetLoginRateLimit() {
  await authRateLimiter.resetKey('127.0.0.1');
  await registerRateLimiter.resetKey('127.0.0.1');
}

export const API = '/api/v1';
export const DEFAULT_PASSWORD = 'password123';

let sequence = 0;
const nextId = () => `${Date.now()}${++sequence}`;

export async function createUser({ name, email, password = DEFAULT_PASSWORD } = {}) {
  const id = nextId();
  const user = await prisma.user.create({
    data: {
      name: name ?? `Test User ${id}`,
      email: email ?? `user${id}@example.com`,
      // Cost 4 instead of the app's 12: bcrypt.compare works with any cost, and tests stay fast.
      password: await bcrypt.hash(password, 4),
    },
  });

  return { ...user, plainPassword: password };
}

// Returns a supertest agent that keeps the auth cookie between requests, like a browser.
export async function loginAs(user) {
  const agent = request.agent(app);
  const res = await agent
    .post(`${API}/auth/login`)
    .send({ email: user.email, password: user.plainPassword });

  if (res.status !== 200) {
    throw new Error(`loginAs(${user.email}) failed: ${res.status} ${JSON.stringify(res.body)}`);
  }

  return agent;
}

export async function createLink(userId, overrides = {}) {
  return prisma.link.create({
    data: {
      userId,
      originalUrl: 'https://example.com/some/long/path',
      shortCode: generateShortCode(),
      ...overrides,
    },
  });
}
