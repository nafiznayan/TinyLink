// Runs the app with NODE_ENV=production. src/config/env.js validates and freezes the config when
// first imported, so this file stubs the env, resets the module cache and imports everything
// dynamically. No static imports from src/ or tests/helpers/ here, or they'd load the test config.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

let request;
let app;
let resetDb;
let disconnectDb;
let factories;

beforeAll(async () => {
  vi.stubEnv('NODE_ENV', 'production');
  vi.resetModules();

  request = (await import('supertest')).default;
  app = (await import('../../src/app.js')).default;
  ({ resetDb, disconnectDb } = await import('../helpers/db.js'));
  factories = await import('../helpers/factories.js');
});

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await disconnectDb();
  vi.unstubAllEnvs();
});

describe('POST /auth/login in production', () => {
  it('AC-7: the cookie is Secure, HttpOnly and SameSite=Strict', async () => {
    const user = await factories.createUser();

    const res = await request(app)
      .post(`${factories.API}/auth/login`)
      .send({ email: user.email, password: user.plainPassword });

    expect(res.status).toBe(200);
    const cookie = res.headers['set-cookie'].find(c => c.startsWith('token='));
    expect(cookie).toMatch(/; Secure/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
  });
});
