// Behind one proxy (TRUST_PROXY_HOPS=1), the client IP comes from X-Forwarded-For.
// Env scenario file: stub, reset modules, then import everything dynamically (see production.test.js).
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

let request;
let app;
let prisma;
let resetDb;
let disconnectDb;
let factories;

beforeAll(async () => {
  vi.stubEnv('TRUST_PROXY_HOPS', '1');
  vi.resetModules();

  request = (await import('supertest')).default;
  app = (await import('../../src/app.js')).default;
  ({ prisma, resetDb, disconnectDb } = await import('../helpers/db.js'));
  factories = await import('../helpers/factories.js');
});

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await disconnectDb();
  vi.unstubAllEnvs();
});

describe('TRUST_PROXY_HOPS=1', () => {
  it('AC-19: the click records the client IP from X-Forwarded-For', async () => {
    const user = await factories.createUser();
    const link = await factories.createLink(user.id, { shortCode: 'proxy01' });

    const res = await request(app)
      .get(`${factories.API}/tinyLink/proxy01`)
      .set('X-Forwarded-For', '203.0.113.7');

    expect(res.status).toBe(302);
    const [click] = await prisma.click.findMany({ where: { linkId: link.id } });
    expect(click.ip).toBe('203.0.113.7');
  });

  it('AC-19: only the hop next to our proxy is trusted; a spoofed left-most entry is ignored', async () => {
    const user = await factories.createUser();
    const link = await factories.createLink(user.id, { shortCode: 'proxy02' });

    // The client sent "1.1.1.1"; our proxy appended the real client address.
    await request(app)
      .get(`${factories.API}/tinyLink/proxy02`)
      .set('X-Forwarded-For', '1.1.1.1, 203.0.113.7');

    const [click] = await prisma.click.findMany({ where: { linkId: link.id } });
    expect(click.ip).toBe('203.0.113.7');
  });

  it('AC-21: the login limiter counts each forwarded client separately', async () => {
    const user = await factories.createUser();
    const attempt = ip =>
      request(app)
        .post(`${factories.API}/auth/login`)
        .set('X-Forwarded-For', ip)
        .send({ email: user.email, password: 'wrong-password' });

    for (let i = 0; i < 20; i++) {
      expect((await attempt('203.0.113.7')).status).toBe(401);
    }

    expect((await attempt('203.0.113.7')).status).toBe(429);
    // A different client behind the same proxy is not affected.
    expect((await attempt('203.0.113.8')).status).toBe(401);
  });
});
