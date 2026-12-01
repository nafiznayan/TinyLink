import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';

import { signToken, verifyToken } from '../../src/common/utils/jwt-utils.js';
import { forge, hs256WithPublicKey, unsignedToken, VALID_CLAIMS } from '../helpers/tokens.js';

const payload = { userId: 'user-1' };
const inOneHour = { expiresIn: '1h' };
const expiredExp = () => Math.floor(Date.now() / 1000) - 60;

describe('verifyToken', () => {
  it('accepts an RS256 token from our key with iss, aud and exp (positive control)', async () => {
    const token = forge(payload, { ...VALID_CLAIMS, ...inOneHour });

    await expect(verifyToken(token)).resolves.toMatchObject(payload);
  });

  it('AC-1: rejects an HS256 token signed with the public key as the secret', async () => {
    await expect(verifyToken(hs256WithPublicKey(payload))).rejects.toThrow();
  });

  it.each(['RS384', 'RS512', 'PS256'])(
    'AC-1: rejects an %s token signed with our own private key',
    async algorithm => {
      const token = forge(payload, { ...VALID_CLAIMS, ...inOneHour, algorithm });

      await expect(verifyToken(token)).rejects.toThrow();
    }
  );

  it('AC-2: rejects an alg:none token', async () => {
    const token = unsignedToken({ ...payload, iss: 'tinylink', aud: 'tinylink-api' });

    await expect(verifyToken(token)).rejects.toThrow();
  });

  it.each([
    ['a wrong issuer', { issuer: 'someone-else', audience: 'tinylink-api' }],
    ['a wrong audience', { issuer: 'tinylink', audience: 'another-api' }],
    ['no issuer', { audience: 'tinylink-api' }],
    ['no audience', { issuer: 'tinylink' }],
    ['no issuer or audience', {}],
  ])('AC-3: rejects an RS256 token with %s', async (_label, claims) => {
    const token = forge(payload, { ...claims, ...inOneHour });

    await expect(verifyToken(token)).rejects.toThrow();
  });

  it('AC-4: rejects an expired token', async () => {
    const token = forge({ ...payload, exp: expiredExp() }, VALID_CLAIMS);

    await expect(verifyToken(token)).rejects.toThrow(jwt.TokenExpiredError);
  });

  it('AC-27: rejects a token with no exp claim', async () => {
    const token = forge(payload, VALID_CLAIMS);

    await expect(verifyToken(token)).rejects.toThrow();
  });
});

describe('signToken', () => {
  it('AC-5: always signs RS256 with iss and aud, even if the caller asks otherwise', async () => {
    const token = await signToken(payload, { algorithm: 'HS256', ...inOneHour });

    const { header, payload: claims } = jwt.decode(token, { complete: true });
    expect(header.alg).toBe('RS256');
    expect(claims).toMatchObject({ iss: 'tinylink', aud: 'tinylink-api' });
    await expect(verifyToken(token)).resolves.toMatchObject(payload);
  });
});
