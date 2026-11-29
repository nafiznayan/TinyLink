import { describe, expect, it } from 'vitest';

import env from '../../src/config/env.js';
import { assertTestDatabaseUrl } from '../helpers/test-db-guard.js';

describe('assertTestDatabaseUrl', () => {
  it.each([
    'postgresql://u:p@localhost:5433/tinylink',
    'postgresql://u:p@localhost:5432/TinyLink',
    'postgresql://u:p@localhost:5433/tinylink_testing',
    'postgresql://u:p@localhost:5433/test_tinylink',
  ])('AC-4: refuses a non-test database: %s', url => {
    expect(() => assertTestDatabaseUrl(url)).toThrow(/must end in "_test"/);
  });

  it.each([undefined, '', 'not a url'])('AC-4: refuses a missing or invalid URL: %j', url => {
    expect(() => assertTestDatabaseUrl(url)).toThrow(/missing or not a valid URL/);
  });

  it.each([
    'postgresql://u:p@localhost:5433/tinylink_test',
    'postgresql://u:p@localhost:5433/tinylink_test?schema=public',
  ])('AC-4: accepts a test database: %s', url => {
    expect(() => assertTestDatabaseUrl(url)).not.toThrow();
  });

  it('AC-4: the database this test run uses is a test database', () => {
    expect(() => assertTestDatabaseUrl(env.databaseUrl)).not.toThrow();
  });
});
