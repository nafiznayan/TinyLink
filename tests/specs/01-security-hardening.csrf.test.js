// CSRF defenses: SameSite=Strict cookies + rejecting cross-site state-changing browser requests.
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import app from '../../src/app.js';
import { disconnectDb, prisma, resetDb } from '../helpers/db.js';
import { API, createLink, createUser, loginAs, resetLoginRateLimit } from '../helpers/factories.js';

const tokenCookie = res => (res.headers['set-cookie'] ?? []).find(c => c.startsWith('token='));

let user;
let agent;
let link;

beforeEach(async () => {
  await resetDb();
  await resetLoginRateLimit();
  user = await createUser();
  agent = await loginAs(user);
  link = await createLink(user.id, { shortCode: 'csrf123' });
});

afterAll(disconnectDb);

describe('auth cookie attributes', () => {
  it('AC-6: login sets an HttpOnly, SameSite=Strict cookie, not Secure outside production', async () => {
    const res = await request(app)
      .post(`${API}/auth/login`)
      .send({ email: user.email, password: user.plainPassword });

    const cookie = tokenCookie(res);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).not.toMatch(/Secure/);
  });

  it('AC-8: logout clears the cookie with the same SameSite/HttpOnly attributes', async () => {
    const res = await agent.post(`${API}/auth/logout`);

    const cookie = tokenCookie(res);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).toMatch(/Expires=Thu, 01 Jan 1970 00:00:00 GMT/);
  });
});

describe('cross-site state-changing requests', () => {
  const crossSite = req => req.set('Sec-Fetch-Site', 'cross-site');

  const expectRejected = res => {
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({
      success: false,
      error: { code: 'FORBIDDEN', message: 'Cross-site request rejected' },
    });
  };

  it('AC-9: POST /links → 403 and no link created', async () => {
    const res = await crossSite(agent.post(`${API}/links`)).send({
      originalUrl: 'https://evil.example/phish',
    });

    expectRejected(res);
    expect(await prisma.link.count()).toBe(1);
  });

  it('AC-9: PATCH /links/:id → 403 and the link is unchanged', async () => {
    const res = await crossSite(agent.patch(`${API}/links/${link.id}`)).send({ isActive: false });

    expectRejected(res);
    expect(await prisma.link.findUnique({ where: { id: link.id } })).toEqual(link);
  });

  it('AC-9: DELETE /links/:id → 403 and the link still exists', async () => {
    const res = await crossSite(agent.delete(`${API}/links/${link.id}`));

    expectRejected(res);
    expect(await prisma.link.count({ where: { id: link.id } })).toBe(1);
  });

  it('AC-9: POST /auth/logout → 403 and the user stays logged in', async () => {
    const res = await crossSite(agent.post(`${API}/auth/logout`));

    expectRejected(res);
    expect(tokenCookie(res)).toBeUndefined();
    expect((await agent.get(`${API}/auth/me`)).status).toBe(200);
  });

  it.each(['same-origin', 'same-site', 'none'])(
    'AC-10: Sec-Fetch-Site: %s is allowed',
    async value => {
      const res = await agent
        .patch(`${API}/links/${link.id}`)
        .set('Sec-Fetch-Site', value)
        .send({ isActive: false });

      expect(res.status).toBe(200);
    }
  );

  it('AC-10: no Sec-Fetch-Site header (curl, servers, apps) is allowed', async () => {
    const res = await agent.post(`${API}/links`).send({ originalUrl: 'https://example.com/ok' });

    expect(res.status).toBe(201);
  });
});

describe('cross-site safe requests', () => {
  it.each([
    ['GET /links', () => `${API}/links`, 200],
    ['GET /auth/me', () => `${API}/auth/me`, 200],
  ])('AC-11: %s with Sec-Fetch-Site: cross-site → allowed', async (_label, path, status) => {
    const res = await agent.get(path()).set('Sec-Fetch-Site', 'cross-site');

    expect(res.status).toBe(status);
  });

  it('AC-11: the redirect works cross-site and records the click', async () => {
    const res = await request(app)
      .get(`${API}/tinyLink/csrf123`)
      .set('Sec-Fetch-Site', 'cross-site');

    expect(res.status).toBe(302);
    expect(await prisma.click.count({ where: { linkId: link.id } })).toBe(1);
  });
});
