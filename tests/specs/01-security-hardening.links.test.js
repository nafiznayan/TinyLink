// Short links may only point at http(s) URLs (F03).
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { disconnectDb, prisma, resetDb } from '../helpers/db.js';
import { API, createLink, createUser, loginAs, resetLoginRateLimit } from '../helpers/factories.js';

// Builds an https URL of exactly `length` characters.
const urlOfLength = length => {
  const prefix = 'https://example.com/';
  return prefix + 'a'.repeat(length - prefix.length);
};

const BAD_URLS = [
  ['a javascript: URL', 'javascript:alert(document.cookie)'],
  ['a data: URL', 'data:text/html,<script>alert(1)</script>'],
  ['a file: URL', 'file:///etc/passwd'],
  ['an ftp: URL', 'ftp://example.com/file'],
  ['a URL with no host', 'http://'],
];

let agent;
let owner;

beforeEach(async () => {
  await resetDb();
  await resetLoginRateLimit();
  owner = await createUser();
  agent = await loginAs(owner);
});

afterAll(disconnectDb);

describe('POST /links: originalUrl', () => {
  it.each(BAD_URLS)('AC-12: rejects %s with 422 and stores nothing', async (_label, url) => {
    const res = await agent.post(`${API}/links`).send({ originalUrl: url });

    expect(res.status).toBe(422);
    expect(res.body.error.message).toBe('originalUrl: Must be an http or https URL');
    expect(await prisma.link.count()).toBe(0);
  });

  it('AC-13: accepts exactly 2048 characters', async () => {
    const res = await agent.post(`${API}/links`).send({ originalUrl: urlOfLength(2048) });

    expect(res.status).toBe(201);
  });

  it('AC-13: rejects 2049 characters with 422', async () => {
    const res = await agent.post(`${API}/links`).send({ originalUrl: urlOfLength(2049) });

    expect(res.status).toBe(422);
    expect(res.body.error.message).toBe('originalUrl: Must be at most 2048 characters');
    expect(await prisma.link.count()).toBe(0);
  });

  it.each([
    'http://example.com',
    'https://example.com/path/to/page?query=1&b=two#section',
    'https://example.com:8443/with-port',
    'http://192.0.2.10/ip-host',
    'https://bücher.example/idn-host',
  ])('AC-14: accepts %s', async url => {
    const res = await agent.post(`${API}/links`).send({ originalUrl: url });

    expect(res.status).toBe(201);
  });

  it('AC-14: trims surrounding whitespace before storing', async () => {
    const res = await agent.post(`${API}/links`).send({ originalUrl: '  https://example.com/x  ' });

    expect(res.status).toBe(201);
    expect(res.body.data.link.originalUrl).toBe('https://example.com/x');
  });
});

describe('PATCH /links/:id: originalUrl', () => {
  it.each(BAD_URLS)('AC-12: rejects %s with 422 and changes nothing', async (_label, url) => {
    const link = await createLink(owner.id);

    const res = await agent.patch(`${API}/links/${link.id}`).send({ originalUrl: url });

    expect(res.status).toBe(422);
    expect(await prisma.link.findUnique({ where: { id: link.id } })).toEqual(link);
  });

  it('AC-14: accepts a new https URL', async () => {
    const link = await createLink(owner.id);

    const res = await agent
      .patch(`${API}/links/${link.id}`)
      .send({ originalUrl: 'https://example.org/new' });

    expect(res.status).toBe(200);
    expect(res.body.data.link.originalUrl).toBe('https://example.org/new');
  });
});
