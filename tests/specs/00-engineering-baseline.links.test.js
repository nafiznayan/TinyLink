// Characterization tests: they pin how link management behaves TODAY.
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import app from '../../src/app.js';
import { disconnectDb, prisma, resetDb } from '../helpers/db.js';
import { API, createLink, createUser, loginAs, resetLoginRateLimit } from '../helpers/factories.js';

const minutesFromNow = minutes => new Date(Date.now() + minutes * 60_000).toISOString();

let owner;
let agent;

beforeEach(async () => {
  await resetDb();
  // Every test here logs in, which would exceed the 20-per-15-min login limit for this file.
  await resetLoginRateLimit();
  owner = await createUser();
  agent = await loginAs(owner);
});

afterAll(disconnectDb);

describe('POST /links', () => {
  it('AC-18: without shortCode → 201 with a generated 7-character code', async () => {
    const res = await agent.post(`${API}/links`).send({ originalUrl: 'https://example.com/a' });

    expect(res.status).toBe(201);
    expect(res.body.data.link).toMatchObject({
      userId: owner.id,
      originalUrl: 'https://example.com/a',
      isActive: true,
      expiresAt: null,
    });
    expect(res.body.data.link.shortCode).toMatch(/^[0-9A-Za-z]{7}$/);
    expect(await prisma.link.count({ where: { userId: owner.id } })).toBe(1);
  });

  it('AC-19: a free custom shortCode → 201 with that code', async () => {
    const res = await agent
      .post(`${API}/links`)
      .send({ originalUrl: 'https://example.com/a', shortCode: 'my-link_1' });

    expect(res.status).toBe(201);
    expect(res.body.data.link.shortCode).toBe('my-link_1');
  });

  it('AC-19: a taken custom shortCode → 409 and no new link', async () => {
    const other = await createUser();
    await createLink(other.id, { shortCode: 'taken' });

    const res = await agent
      .post(`${API}/links`)
      .send({ originalUrl: 'https://example.com/a', shortCode: 'taken' });

    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('Short code is already in use');
    expect(await prisma.link.count()).toBe(1);
  });

  it('AC-20: expiresAt in the past → 422 and no link', async () => {
    const res = await agent
      .post(`${API}/links`)
      .send({ originalUrl: 'https://example.com/a', expiresAt: minutesFromNow(-1) });

    expect(res.status).toBe(422);
    expect(res.body.error.message).toBe('Expiration date must be in the future');
    expect(await prisma.link.count()).toBe(0);
  });

  it('AC-20: expiresAt in the future → 201 and stored', async () => {
    const expiresAt = minutesFromNow(60);

    const res = await agent
      .post(`${API}/links`)
      .send({ originalUrl: 'https://example.com/a', expiresAt });

    expect(res.status).toBe(201);
    expect(res.body.data.link.expiresAt).toBe(expiresAt);
  });

  it.each([
    ['a missing originalUrl', {}],
    ['an invalid originalUrl', { originalUrl: 'not a url' }],
    ['a too-short shortCode', { originalUrl: 'https://example.com', shortCode: 'ab' }],
    ['a shortCode with spaces', { originalUrl: 'https://example.com', shortCode: 'has space' }],
  ])('AC-20: %s → 422', async (_label, body) => {
    const res = await agent.post(`${API}/links`).send(body);

    expect(res.status).toBe(422);
    expect(await prisma.link.count()).toBe(0);
  });
});

describe('GET /links', () => {
  it('AC-21: paginates newest first with correct totals', async () => {
    const now = Date.now();
    // Explicit createdAt: links created in the same millisecond would make the order random.
    await createLink(owner.id, { shortCode: 'oldest', createdAt: new Date(now - 3000) });
    await createLink(owner.id, { shortCode: 'middle', createdAt: new Date(now - 2000) });
    await createLink(owner.id, { shortCode: 'newest', createdAt: new Date(now - 1000) });

    const res = await agent.get(`${API}/links?page=2&limit=1`);

    expect(res.status).toBe(200);
    expect(res.body.data.links.map(link => link.shortCode)).toEqual(['middle']);
    expect(res.body.data.pagination).toEqual({ page: 2, limit: 1, total: 3, totalPages: 3 });
  });

  it("AC-21: only lists the caller's own links, 10 per page by default", async () => {
    const other = await createUser();
    await createLink(other.id);
    for (let i = 0; i < 12; i++) await createLink(owner.id);

    const res = await agent.get(`${API}/links`);

    expect(res.body.data.links).toHaveLength(10);
    expect(res.body.data.links.every(link => link.userId === owner.id)).toBe(true);
    expect(res.body.data.pagination).toEqual({ page: 1, limit: 10, total: 12, totalPages: 2 });
  });

  it.each(['page=0', 'limit=0', 'limit=101', 'page=abc'])('AC-21: ?%s → 422', async query => {
    const res = await agent.get(`${API}/links?${query}`);

    expect(res.status).toBe(422);
  });
});

describe("other users' links", () => {
  it.each([
    ['GET', (a, id) => a.get(`${API}/links/${id}`)],
    ['PATCH', (a, id) => a.patch(`${API}/links/${id}`).send({ isActive: false })],
    ['DELETE', (a, id) => a.delete(`${API}/links/${id}`)],
    ['GET analytics', (a, id) => a.get(`${API}/links/${id}/analytics`)],
  ])("AC-22: %s on user B's link → 404 and the link is unchanged", async (_method, send) => {
    const otherUser = await createUser();
    const theirLink = await createLink(otherUser.id);

    const res = await send(agent, theirLink.id);

    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('Link not found');
    expect(await prisma.link.findUnique({ where: { id: theirLink.id } })).toEqual(theirLink);
  });
});

describe('GET /links/:id', () => {
  it('AC-22: own link → 200', async () => {
    const link = await createLink(owner.id);

    const res = await agent.get(`${API}/links/${link.id}`);

    expect(res.status).toBe(200);
    expect(res.body.data.link.id).toBe(link.id);
  });

  it('AC-22: a malformed id → 422', async () => {
    const res = await agent.get(`${API}/links/not-a-uuid`);

    expect(res.status).toBe(422);
  });
});

describe('PATCH /links/:id', () => {
  it('AC-23: an empty body → 422 and nothing changes', async () => {
    const link = await createLink(owner.id);

    const res = await agent.patch(`${API}/links/${link.id}`).send({});

    expect(res.status).toBe(422);
    expect(await prisma.link.findUnique({ where: { id: link.id } })).toEqual(link);
  });

  it('AC-23: isActive: false → 200 and persisted', async () => {
    const link = await createLink(owner.id);

    const res = await agent.patch(`${API}/links/${link.id}`).send({ isActive: false });

    expect(res.status).toBe(200);
    expect(res.body.data.link.isActive).toBe(false);
    expect((await prisma.link.findUnique({ where: { id: link.id } })).isActive).toBe(false);
  });

  it('AC-23: changing shortCode to a taken one → 409', async () => {
    await createLink(owner.id, { shortCode: 'first' });
    const second = await createLink(owner.id, { shortCode: 'second' });

    const res = await agent.patch(`${API}/links/${second.id}`).send({ shortCode: 'first' });

    expect(res.status).toBe(409);
  });
});

describe('DELETE /links/:id', () => {
  it('AC-24: → 200, and the link and its clicks are gone', async () => {
    const link = await createLink(owner.id);
    await prisma.click.createMany({ data: [{ linkId: link.id }, { linkId: link.id }] });

    const res = await agent.delete(`${API}/links/${link.id}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: null, message: 'Link deleted successfully' });
    expect(await prisma.link.count({ where: { id: link.id } })).toBe(0);
    expect(await prisma.click.count({ where: { linkId: link.id } })).toBe(0);
  });
});

describe('GET /links/:id/analytics', () => {
  it('AC-24: returns total clicks and the clicks for an own link', async () => {
    const link = await createLink(owner.id);
    await prisma.click.createMany({ data: [{ linkId: link.id }, { linkId: link.id }] });

    const res = await agent.get(`${API}/links/${link.id}/analytics`);

    expect(res.status).toBe(200);
    expect(res.body.data.totalClicks).toBe(2);
    expect(res.body.data.clicks).toHaveLength(2);
  });
});

describe('authentication on /links', () => {
  const id = randomUUID();

  it.each([
    ['POST', `/links`],
    ['GET', `/links`],
    ['GET', `/links/${id}`],
    ['PATCH', `/links/${id}`],
    ['DELETE', `/links/${id}`],
    ['GET', `/links/${id}/analytics`],
  ])('AC-25: %s %s without a cookie → 401', async (method, path) => {
    const res = await request(app)[method.toLowerCase()](`${API}${path}`);

    expect(res.status).toBe(401);
  });
});
