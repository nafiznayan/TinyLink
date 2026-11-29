// Characterization tests: they pin how redirects behave TODAY.
// changes in spec 05 (F09, F10): the redirect moves to /:code and click recording goes async.
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import app from '../../src/app.js';
import { disconnectDb, prisma, resetDb } from '../helpers/db.js';
import { API, createLink, createUser } from '../helpers/factories.js';

const redirect = code => request(app).get(`${API}/tinyLink/${code}`);

let owner;

beforeEach(async () => {
  await resetDb();
  owner = await createUser();
});

afterAll(disconnectDb);

describe('GET /tinyLink/:shortCode', () => {
  it('AC-26: an active link → 302 to originalUrl and exactly one click recorded', async () => {
    const link = await createLink(owner.id, {
      shortCode: 'abc1234',
      originalUrl: 'https://example.com/landing?ref=x',
    });

    const res = await redirect('abc1234')
      .set('User-Agent', 'TinyLinkTest/1.0')
      .set('Referer', 'https://news.example.org/post');

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('https://example.com/landing?ref=x');

    const clicks = await prisma.click.findMany({ where: { linkId: link.id } });
    expect(clicks).toHaveLength(1);
    expect(clicks[0]).toMatchObject({
      userAgent: 'TinyLinkTest/1.0',
      referer: 'https://news.example.org/post',
    });
    // changes in spec 06 (F11): raw IPs will be hashed or truncated
    expect(clicks[0].ip).toBeTruthy();
  });

  it('AC-26: every visit records its own click', async () => {
    const link = await createLink(owner.id, { shortCode: 'abc1234' });

    await redirect('abc1234');
    await redirect('abc1234');

    expect(await prisma.click.count({ where: { linkId: link.id } })).toBe(2);
  });

  it.each([
    ['a disabled link', { isActive: false }, 410, 'Short link is disabled'],
    [
      'an expired link',
      { expiresAt: new Date(Date.now() - 60_000) },
      410,
      'Short link has expired',
    ],
  ])('AC-27: %s → %i and no click recorded', async (_label, state, status, message) => {
    // Created through Prisma: the API itself refuses to create an already-expired link.
    await createLink(owner.id, { shortCode: 'gone123', ...state });

    const res = await redirect('gone123');

    expect(res.status).toBe(status);
    expect(res.body.error.message).toBe(message);
    expect(await prisma.click.count()).toBe(0);
  });

  it('AC-27: an unknown code → 404 and no click recorded', async () => {
    const res = await redirect('nope123');

    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('Short link not found');
    expect(await prisma.click.count()).toBe(0);
  });
});
