// Registration and login hardening (F06, F12, R7).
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
