// Builders for hand-made (often malicious) tokens. Tests use these to play the attacker, who
// controls every part of a JWT: header, claims and signature.
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import jwt from 'jsonwebtoken';

import env from '../../src/config/env.js';

export const privateKey = readFileSync('secretKeys/jwt-private.pem', 'utf8');
export const publicKey = readFileSync('secretKeys/jwt-public.pem', 'utf8');

export const VALID_CLAIMS = { issuer: 'tinylink', audience: 'tinylink-api' };

const base64url = value => Buffer.from(JSON.stringify(value)).toString('base64url');

// Signs with OUR private key, but with whatever algorithm and claims the test chooses.
export const forge = (payload, options = {}) =>
  jwt.sign(payload, privateKey, { algorithm: 'RS256', ...options });

// A token with `alg: none` and an empty signature.
export const unsignedToken = payload =>
  `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url(payload)}.`;

// The classic "algorithm confusion" attack: HMAC-sign with the PUBLIC key as the secret.
export const hs256WithPublicKey = payload => jwt.sign(payload, publicKey, { algorithm: 'HS256' });

// A `token` cookie signed the way cookie-parser expects (cookie-signature: HMAC-SHA256, base64,
// padding stripped, "s:" prefix). Lets a test send a forged JWT past the cookie-signature check,
// so the request really reaches verifyToken.
export function signedTokenCookie(token) {
  const signature = createHmac('sha256', env.cookieSecret)
    .update(token)
    .digest('base64')
    .replace(/=+$/, '');
  return `token=${encodeURIComponent(`s:${token}.${signature}`)}`;
}
