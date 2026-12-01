// Default config (TRUST_PROXY_HOPS=0, pinned in .env.test): X-Forwarded-For is NOT trusted,
// otherwise any client could pick its own IP and dodge rate limits.
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import app from '../../src/app.js';
import env from '../../src/config/env.js';
import { disconnectDb, prisma, resetDb } from '../helpers/db.js';
import { API, createLink, createUser } from '../helpers/factories.js';

beforeEach(resetDb);
afterAll(disconnectDb);

describe('TRUST_PROXY_HOPS=0 (default)', () => {
  it('AC-20: the test config really is the default', () => {
    expect(env.trustProxyHops).toBe(0);
  });

  it('AC-20: X-Forwarded-For is ignored; the click records the socket address', async () => {
    const user = await createUser();
    const link = await createLink(user.id, { shortCode: 'direct1' });

    await request(app).get(`${API}/tinyLink/direct1`).set('X-Forwarded-For', '203.0.113.7');

    const [click] = await prisma.click.findMany({ where: { linkId: link.id } });
    expect(click.ip).not.toBe('203.0.113.7');
    expect(click.ip).toMatch(/127\.0\.0\.1$|^::1$/);
  });
});
