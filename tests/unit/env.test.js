import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

import { formatEnvIssues, parseEnv } from '../../src/config/env.js';

const VALID = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5433/tinylink_test',
  COOKIE_SECRET: 'x'.repeat(32),
};

const variablesIn = result => result.issues.map(issue => issue.variable);

describe('parseEnv', () => {
  it('AC-6: missing COOKIE_SECRET is reported by name', () => {
    const result = parseEnv({ DATABASE_URL: VALID.DATABASE_URL });

    expect(result.ok).toBe(false);
    expect(variablesIn(result)).toEqual(['COOKIE_SECRET']);
  });

  it('AC-7: COOKIE_SECRET shorter than 32 characters is rejected', () => {
    const result = parseEnv({ ...VALID, COOKIE_SECRET: 'x'.repeat(31) });

    expect(result.ok).toBe(false);
    expect(variablesIn(result)).toEqual(['COOKIE_SECRET']);
  });

  it('AC-7: COOKIE_SECRET of exactly 32 characters is accepted', () => {
    expect(parseEnv(VALID).ok).toBe(true);
  });

  it('AC-8: every invalid variable is reported in one run', () => {
    const result = parseEnv({
      NODE_ENV: 'staging',
      PORT: '99999',
      DATABASE_URL: 'mysql://localhost/db',
      COOKIE_SECRET: 'short',
    });

    expect(result.ok).toBe(false);
    expect(variablesIn(result).sort()).toEqual(
      ['COOKIE_SECRET', 'DATABASE_URL', 'NODE_ENV', 'PORT'].sort()
    );
  });

  it.each([
    ['DATABASE_URL', { ...VALID, DATABASE_URL: undefined }],
    ['DATABASE_URL', { ...VALID, DATABASE_URL: 'mysql://localhost/db' }],
    ['PORT', { ...VALID, PORT: '0' }],
    ['PORT', { ...VALID, PORT: 'abc' }],
    ['NODE_ENV', { ...VALID, NODE_ENV: 'prod' }],
  ])('AC-8: rejects an invalid %s', (variable, source) => {
    const result = parseEnv(source);

    expect(result.ok).toBe(false);
    expect(variablesIn(result)).toContain(variable);
  });

  it('AC-9: the error output never contains a variable value', () => {
    const secrets = {
      NODE_ENV: 'SECRET-NODE-ENV-VALUE',
      PORT: 'SECRET-PORT-VALUE',
      DATABASE_URL: 'mysql://SECRET-USER:SECRET-PASSWORD@SECRET-HOST/db',
      COOKIE_SECRET: 'SECRET-SHORT',
    };

    const result = parseEnv(secrets);
    const output = formatEnvIssues(result.issues);

    expect(result.ok).toBe(false);
    for (const value of Object.values(secrets)) expect(output).not.toContain(value);
    expect(output).not.toMatch(/SECRET-/);
  });

  it('AC-10: NODE_ENV defaults to development, PORT to 3000, TRUST_PROXY_HOPS to 0', () => {
    const result = parseEnv(VALID);

    expect(result.ok).toBe(true);
    // Changed deliberately in spec 01 (F07): the config gained trustProxyHops.
    expect(result.env).toEqual({
      nodeEnv: 'development',
      port: 3000,
      databaseUrl: VALID.DATABASE_URL,
      cookieSecret: VALID.COOKIE_SECRET,
      trustProxyHops: 0,
    });
  });

  it.each(['-1', '11', '1.5', 'abc'])(
    'AC-22 (spec 01): rejects TRUST_PROXY_HOPS=%s, naming the variable',
    value => {
      const result = parseEnv({ ...VALID, TRUST_PROXY_HOPS: value });

      expect(result.ok).toBe(false);
      expect(result.issues.map(issue => issue.variable)).toEqual(['TRUST_PROXY_HOPS']);
    }
  );

  it.each([
    ['0', 0],
    ['1', 1],
    ['10', 10],
    ['', 0],
  ])('AC-22 (spec 01): accepts TRUST_PROXY_HOPS=%j as %i', (value, expected) => {
    const result = parseEnv({ ...VALID, TRUST_PROXY_HOPS: value });

    expect(result.ok).toBe(true);
    expect(result.env.trustProxyHops).toBe(expected);
  });

  it('AC-10: blank NODE_ENV and PORT (e.g. "PORT=" in .env) fall back to the defaults', () => {
    const result = parseEnv({ ...VALID, NODE_ENV: '', PORT: '' });

    expect(result.ok).toBe(true);
    expect(result.env).toMatchObject({ nodeEnv: 'development', port: 3000 });
  });

  it('AC-6: a blank required variable is reported as missing', () => {
    const result = parseEnv({ ...VALID, COOKIE_SECRET: '', DATABASE_URL: '' });

    expect(result.ok).toBe(false);
    expect(result.issues).toEqual(
      expect.arrayContaining([
        { variable: 'COOKIE_SECRET', message: 'is required' },
        { variable: 'DATABASE_URL', message: 'is required' },
      ])
    );
  });

  it('AC-10: the returned config is frozen', () => {
    const { env } = parseEnv(VALID);

    expect(Object.isFrozen(env)).toBe(true);
  });
});

describe('env.js at startup', () => {
  it('AC-6: exits with code 1 and names COOKIE_SECRET when it is missing', () => {
    const envModuleUrl = pathToFileURL(path.resolve('src/config/env.js')).href;

    const child = spawnSync(process.execPath, ['-e', `import(${JSON.stringify(envModuleUrl)})`], {
      encoding: 'utf8',
      // A minimal environment. DOTENV_PATH points at a file that doesn't exist, otherwise
      // `import 'dotenv/config'` would fill COOKIE_SECRET from the developer's real .env and this
      // test would pass for the wrong reason.
      env: {
        PATH: process.env.PATH,
        SystemRoot: process.env.SystemRoot,
        DOTENV_PATH: path.join(os.tmpdir(), 'tinylink-nonexistent.env'),
        DOTENV_QUIET: 'true',
        DATABASE_URL: VALID.DATABASE_URL,
      },
    });

    expect(child.status).toBe(1);
    expect(child.stderr).toContain('COOKIE_SECRET');
  });
});
