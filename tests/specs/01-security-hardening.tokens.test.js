// End-to-end: forged tokens sent as a correctly SIGNED cookie, so each request gets past
// cookie-parser and really reaches verifyToken. The "not 'Token is required'" assertion proves it.
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import app from '../../src/app.js';
import { disconnectDb, resetDb } from '../helpers/db.js';
import { API, createUser } from '../helpers/factories.js';
import {
  forge,
  hs256WithPublicKey,
  signedTokenCookie,
  unsignedToken,
  VALID_CLAIMS,
} from '../helpers/tokens.js';

let user;

beforeEach(async () => {
  await resetDb();
  user = await createUser();
});

afterAll(disconnectDb);

const me = token => request(app).get(`${API}/auth/me`).set('Cookie', signedTokenCookie(token));

const expectRejectedByVerifyToken = res => {
  expect(res.status).toBe(401);
  expect(res.body.error.message).not.toBe('Token is required');
};

describe('GET /auth/me with forged tokens', () => {
  it('accepts a correctly signed token (positive control for the forging helpers)', async () => {
    const res = await me(forge({ userId: user.id }, { ...VALID_CLAIMS, expiresIn: '1h' }));

    expect(res.status).toBe(200);
  });

  it('AC-1: HS256 signed with the public key → 401', async () => {
    expectRejectedByVerifyToken(await me(hs256WithPublicKey({ userId: user.id })));
  });

  it('AC-1: RS512 signed with our private key → 401', async () => {
    const token = forge(
      { userId: user.id },
      { ...VALID_CLAIMS, expiresIn: '1h', algorithm: 'RS512' }
    );

    expectRejectedByVerifyToken(await me(token));
  });

  it('AC-2: alg:none → 401', async () => {
    const token = unsignedToken({ userId: user.id, iss: 'tinylink', aud: 'tinylink-api' });

    expectRejectedByVerifyToken(await me(token));
  });

  it('AC-3: RS256 without iss/aud (a pre-spec-01 token) → 401', async () => {
    expectRejectedByVerifyToken(await me(forge({ userId: user.id }, { expiresIn: '1h' })));
  });

  it('AC-4: expired → 401 "Token expired"', async () => {
    const exp = Math.floor(Date.now() / 1000) - 60;
    const res = await me(forge({ userId: user.id, exp }, VALID_CLAIMS));

    expectRejectedByVerifyToken(res);
    expect(res.body.error.message).toBe('Token expired');
  });

  it('AC-27: no exp → 401', async () => {
    expectRejectedByVerifyToken(await me(forge({ userId: user.id }, VALID_CLAIMS)));
  });
});
