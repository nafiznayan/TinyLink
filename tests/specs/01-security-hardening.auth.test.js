// Registration and login hardening (F06, F12, R7).
import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import app from '../../src/app.js';
import { disconnectDb, prisma, resetDb } from '../helpers/db.js';
import { API, createUser, resetLoginRateLimit } from '../helpers/factories.js';

const signUp = { name: 'Grace Hopper', email: 'grace@example.com', password: 'password123' };
const register = body => request(app).post(`${API}/auth/register`).send(body);

beforeEach(async () => {
  await resetDb();
  await resetLoginRateLimit();
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(disconnectDb);

describe('POST /auth/register: duplicate emails', () => {
  it('AC-15: two concurrent registrations → one 201, one 409, never 500, one user', async () => {
    const responses = await Promise.all([register(signUp), register(signUp)]);

    expect(responses.map(res => res.status).sort()).toEqual([201, 409]);
    const conflict = responses.find(res => res.status === 409);
    expect(conflict.body).toMatchObject({
      success: false,
      error: { code: 'CONFLICT', message: 'Email is already registered' },
    });
    expect(await prisma.user.count()).toBe(1);
  });

  it('AC-16: a sequential duplicate → 409 CONFLICT (unchanged contract)', async () => {
    expect((await register(signUp)).status).toBe(201);

    const res = await register({ ...signUp, name: 'Someone Else' });

    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({
      code: 'CONFLICT',
      message: 'Email is already registered',
    });
    expect(await prisma.user.count()).toBe(1);
  });

  it('AC-16: emails differing only in case are the same account', async () => {
    await createUser({ email: 'grace@example.com' });

    const res = await register({ ...signUp, email: 'GRACE@Example.com' });

    expect(res.status).toBe(409);
  });
});

describe('POST /auth/register: rate limit', () => {
  it('AC-17: the 21st registration from one IP in an hour → 429, and nothing is created', async () => {
    // The limiter runs before validation, so invalid bodies (fast 422s) use up the allowance.
    for (let i = 0; i < 20; i++) {
      expect((await register({})).status).toBe(422);
    }

    const res = await register(signUp);

    expect(res.status).toBe(429);
    expect(res.body).toMatchObject({
      success: false,
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many registration attempts. Please try again later.',
      },
    });
    expect(await prisma.user.count()).toBe(0);
  });
});

describe('POST /auth/login: no user enumeration', () => {
  const login = body => request(app).post(`${API}/auth/login`).send(body);
  const summary = res => ({
    status: res.status,
    code: res.body.error?.code,
    message: res.body.error?.message,
  });

  it('AC-18: an unknown email still costs a full bcrypt comparison (cost 12)', async () => {
    const compare = vi.spyOn(bcrypt, 'compare');

    const res = await login({ email: 'nobody@example.com', password: 'wrong-password' });

    expect(res.status).toBe(401);
    expect(compare).toHaveBeenCalledTimes(1);
    expect(compare).toHaveBeenCalledWith(
      'wrong-password',
      expect.stringMatching(/^\$2[aby]\$12\$/)
    );
  });

  it('AC-18: unknown email and wrong password get identical responses', async () => {
    const user = await createUser();

    const wrongPassword = await login({ email: user.email, password: 'wrong-password' });
    const unknownEmail = await login({ email: 'nobody@example.com', password: 'wrong-password' });

    expect(summary(unknownEmail)).toEqual(summary(wrongPassword));
    expect(summary(unknownEmail)).toEqual({
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Invalid login',
    });
  });
});
