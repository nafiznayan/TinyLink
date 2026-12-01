import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';

const publicKey = fs.readFileSync(path.resolve('secretKeys/jwt-public.pem'), 'utf8');
const privateKey = fs.readFileSync(path.resolve('secretKeys/jwt-private.pem'), 'utf8');

const ALGORITHM = 'RS256';

// Who issued the token and who it's for. Verifying both means a token minted for another service
// (even one sharing our keys) is useless here.
const CLAIMS = { issuer: 'tinylink', audience: 'tinylink-api' };

export const signToken = (payload, options = {}) =>
  new Promise((resolve, reject) => {
    // Spread caller options FIRST so they can never override the algorithm or claims.
    jwt.sign(payload, privateKey, { ...options, algorithm: ALGORITHM, ...CLAIMS }, (err, token) =>
      err ? reject(err) : resolve(token)
    );
  });

export const verifyToken = token =>
  new Promise((resolve, reject) => {
    // `algorithms` (plural, an allow-list) is the option jsonwebtoken reads. Without it, any
    // algorithm valid for an RSA key (RS384, RS512, PS256…) would be accepted.
    jwt.verify(token, publicKey, { algorithms: [ALGORITHM], ...CLAIMS }, (err, payload) => {
      if (err) return reject(err);

      // jsonwebtoken only checks `exp` when it's present; a token without one would never expire.
      if (typeof payload.exp !== 'number') {
        return reject(new jwt.JsonWebTokenError('jwt expiration is required'));
      }

      resolve(payload);
    });
  });
