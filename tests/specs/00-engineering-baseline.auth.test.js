// Characterization tests: they pin how auth behaves TODAY, flaws included.
// Where a later spec deliberately changes behavior, the test says so.
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import app from '../../src/app.js';
import { disconnectDb, prisma, resetDb } from '../helpers/db.js';
import { API, createUser, loginAs } from '../helpers/factories.js';

const validSignUp = { name: 'Ada Lovelace', email: 'ada@example.com', password: 'password123' };

const tokenCookie = res => (res.headers['set-cookie'] ?? []).find(c => c.startsWith('token='));

beforeEach(resetDb);
afterAll(disconnectDb);

describe('POST /auth/register', () => {
  it('AC-11: valid data → 201 with id, name, email and no password', async () => {
    const res = await request(app).post(`${API}/auth/register`).send(validSignUp);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(Object.keys(res.body.data.user).sort()).toEqual(['email', 'id', 'name']);
    expect(res.body.data.user).toMatchObject({ name: 'Ada Lovelace', email: 'ada@example.com' });

    const stored = await prisma.user.findUnique({ where: { email: 'ada@example.com' } });
    expect(stored.id).toBe(res.body.data.user.id);
    expect(stored.password).not.toBe(validSignUp.password); // stored hashed
  });

  it('AC-11: email is normalized to lowercase before saving', async () => {
    const res = await request(app)
      .post(`${API}/auth/register`)
      .send({ ...validSignUp, email: '  Ada@Example.COM ' });

    expect(res.status).toBe(201);
    expect(res.body.data.user.email).toBe('ada@example.com');
  });

  it('AC-12: an already-used email → 409 and no second user', async () => {
    // changes in spec 01 (F06): the check-then-create race will also map P2002 to 409
    await createUser({ email: 'ada@example.com' });

    const res = await request(app).post(`${API}/auth/register`).send(validSignUp);

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ success: false, error: { code: 'CONFLICT' } });
    expect(await prisma.user.count()).toBe(1);
  });

  it.each([
    ['an invalid email', { email: 'not-an-email' }, 'email: Invalid email address'],
    ['a short password', { password: '12345' }, 'password: Password must be at least 6 characters'],
    ['a short name', { name: 'A' }, 'name: Name must be at least 2 characters'],
  ])('AC-13: %s → 422 and no user created', async (_label, override, message) => {
    const res = await request(app)
      .post(`${API}/auth/register`)
      .send({ ...validSignUp, ...override });

    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({
      success: false,
      error: { code: 'VALIDATION_ERROR', message },
    });
    expect(await prisma.user.count()).toBe(0);
  });
});

describe('POST /auth/login', () => {
  it('AC-14: correct credentials → 200 and a signed HttpOnly token cookie', async () => {
    const user = await createUser();

    const res = await request(app)
      .post(`${API}/auth/login`)
      .send({ email: user.email, password: user.plainPassword });

    expect(res.status).toBe(200);
    expect(res.body.data.user).toEqual({ id: user.id, name: user.name, email: user.email });

    const cookie = tokenCookie(res);
    expect(cookie).toMatch(/^token=s%3A/); // "s:" prefix = signed by cookie-parser
    expect(cookie).toMatch(/HttpOnly/);
    // Changed deliberately in spec 01 (F02): Lax → Strict as a CSRF defense.
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).not.toMatch(/Secure/);
  });

  it('AC-15: a wrong password and an unknown email get the same 401 message', async () => {
    // changes in spec 01 (F12): responses also get equal timing (no user enumeration)
    const user = await createUser();

    const wrongPassword = await request(app)
      .post(`${API}/auth/login`)
      .send({ email: user.email, password: 'wrong-password' });
    const unknownEmail = await request(app)
      .post(`${API}/auth/login`)
      .send({ email: 'nobody@example.com', password: 'wrong-password' });

    for (const res of [wrongPassword, unknownEmail]) {
      expect(res.status).toBe(401);
      expect(res.body.error.message).toBe('Invalid login');
      expect(tokenCookie(res)).toBeUndefined();
    }
  });
});

describe('GET /auth/me', () => {
  it('AC-16: without a cookie → 401', async () => {
    const res = await request(app).get(`${API}/auth/me`);

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Token is required' },
    });
  });

  it('AC-16: with a tampered cookie → 401', async () => {
    const res = await request(app).get(`${API}/auth/me`).set('Cookie', 'token=s%3Aforged.value');

    expect(res.status).toBe(401);
  });

  it('AC-16: with a valid cookie → 200 and the user without a password', async () => {
    const user = await createUser();
    const agent = await loginAs(user);

    const res = await agent.get(`${API}/auth/me`);

    expect(res.status).toBe(200);
    expect(res.body.data.user).toMatchObject({ id: user.id, name: user.name, email: user.email });
    expect(res.body.data.user).not.toHaveProperty('password');
  });
});

describe('POST /auth/logout', () => {
  it('AC-17: → 200 and the token cookie is cleared', async () => {
    const user = await createUser();
    const agent = await loginAs(user);

    const res = await agent.post(`${API}/auth/logout`);

    expect(res.status).toBe(200);
    // clearCookie with `signed: true` sends a signed EMPTY value ("s:.<sig>") with an expiry in the
    // past. The value isn't blank, but the browser deletes the cookie because it has expired.
    const cookie = tokenCookie(res);
    expect(cookie).toMatch(/Expires=Thu, 01 Jan 1970 00:00:00 GMT/);

    // The agent dropped the expired cookie, so it's logged out now.
    expect((await agent.get(`${API}/auth/me`)).status).toBe(401);
  });
});
