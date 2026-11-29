import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('npm run db:test:prepare', () => {
  it('R4: always migrates the database from .env.test, even if the shell exports another DATABASE_URL', () => {
    const result = spawnSync('npm', ['run', 'db:test:prepare'], {
      encoding: 'utf8',
      shell: process.platform === 'win32',
      // Simulates a developer whose shell still points at a dev (or production) database.
      env: {
        ...process.env,
        DATABASE_URL: 'postgresql://tinylink:tinylink_password@localhost:5433/tinylink',
      },
    });
    const output = result.stdout + result.stderr;

    expect(result.status).toBe(0);
    expect(output).toContain('"tinylink_test"');
    expect(output).not.toContain('PostgreSQL database "tinylink",');
  });
});
