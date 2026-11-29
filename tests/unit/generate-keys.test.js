import { spawnSync } from 'node:child_process';
import { createPrivateKey, createPublicKey } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const SCRIPT = path.resolve('scripts/generate-keys.js');

const runGenerator = (...args) =>
  spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });

describe('scripts/generate-keys.js', () => {
  let outDir;
  const readKeys = () => ({
    privateKey: readFileSync(path.join(outDir, 'jwt-private.pem'), 'utf8'),
    publicKey: readFileSync(path.join(outDir, 'jwt-public.pem'), 'utf8'),
  });

  // A temp folder, so the test never touches the real secretKeys/.
  beforeEach(() => {
    outDir = path.join(mkdtempSync(path.join(os.tmpdir(), 'tinylink-keys-')), 'keys');
  });

  afterEach(() => {
    rmSync(path.dirname(outDir), { recursive: true, force: true });
  });

  it('R6: creates a valid RSA key pair', () => {
    const result = runGenerator('--out', outDir);

    expect(result.status).toBe(0);
    const { privateKey, publicKey } = readKeys();
    expect(createPrivateKey(privateKey).asymmetricKeyType).toBe('rsa');
    expect(createPublicKey(publicKey).asymmetricKeyType).toBe('rsa');
  });

  it.skipIf(process.platform === 'win32')(
    'R6: the private key is readable only by its owner',
    () => {
      runGenerator('--out', outDir);

      expect(statSync(path.join(outDir, 'jwt-private.pem')).mode & 0o777).toBe(0o600);
    }
  );

  it('AC-5: refuses to overwrite existing keys without --force', () => {
    runGenerator('--out', outDir);
    const before = readKeys();

    const result = runGenerator('--out', outDir);

    expect(result.status).not.toBe(0);
    expect(result.stderr).toMatch(/--force/);
    expect(readKeys()).toEqual(before);
  });

  it('AC-5: replaces existing keys with --force', () => {
    runGenerator('--out', outDir);
    const before = readKeys();

    const result = runGenerator('--out', outDir, '--force');

    expect(result.status).toBe(0);
    expect(readKeys().privateKey).not.toBe(before.privateKey);
  });
});
