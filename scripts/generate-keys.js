// Generates the RS256 key pair used to sign and verify JWTs.
//
//   npm run keys:generate                  → writes secretKeys/jwt-{private,public}.pem
//   npm run keys:generate -- --force       → overwrites existing keys
//   node scripts/generate-keys.js --out <dir>
//
// Uses Node's crypto module rather than openssl, so it behaves the same on Windows, macOS and CI.
import { generateKeyPairSync } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    force: { type: 'boolean', default: false },
    out: { type: 'string' },
  },
});

const outDir = path.resolve(values.out ?? path.join(import.meta.dirname, '..', 'secretKeys'));
const privatePath = path.join(outDir, 'jwt-private.pem');
const publicPath = path.join(outDir, 'jwt-public.pem');

if (!values.force && (existsSync(privatePath) || existsSync(publicPath))) {
  console.error(
    `Keys already exist in ${outDir}. Refusing to overwrite.\n` +
      'Re-run with --force to replace them. This invalidates every token already issued.'
  );
  process.exit(1);
}

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

mkdirSync(outDir, { recursive: true });
writeFileSync(privatePath, privateKey, { mode: 0o600 });
// `mode` only applies when a file is created, so tighten it explicitly on --force overwrites.
// (On Windows this is a no-op; NTFS permissions come from the folder.)
chmodSync(privatePath, 0o600);
writeFileSync(publicPath, publicKey, { mode: 0o644 });

console.log(`RS256 key pair written to ${outDir}`);
