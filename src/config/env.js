// The ONLY module that reads process.env. Everything else imports the validated, frozen config.
//
// Validation runs at import time, so a misconfigured app fails at startup with a clear message
// instead of failing later with a confusing error (e.g. a 401 when COOKIE_SECRET is missing).
import 'dotenv/config';
import * as z from 'zod';

// A blank line like `PORT=` in .env arrives as '' (not undefined). Treat it as "not set", so
// defaults still apply and required variables report "is required".
const blankAsUnset = schema => z.preprocess(value => (value === '' ? undefined : value), schema);

// Error messages are fixed strings on purpose: they never echo the value, so secrets can't leak
// into logs or CI output.
const EnvSchema = z.object({
  NODE_ENV: blankAsUnset(
    z
      .enum(['development', 'test', 'production'], {
        error: 'must be one of development, test, production',
      })
      .default('development')
  ),
  PORT: blankAsUnset(
    z.coerce
      .number({ error: 'must be an integer' })
      .int('must be an integer')
      .min(1, 'must be between 1 and 65535')
      .max(65535, 'must be between 1 and 65535')
      .default(3000)
  ),
  DATABASE_URL: blankAsUnset(
    z
      .string({ error: 'is required' })
      .regex(/^postgres(ql)?:\/\//, 'must start with postgresql:// or postgres://')
  ),
  COOKIE_SECRET: blankAsUnset(
    z.string({ error: 'is required' }).min(32, 'must be at least 32 characters')
  ),
  // How many reverse proxies (load balancers) sit in front of the app. 0 = none: X-Forwarded-For
  // is ignored, because otherwise any client could claim any IP and dodge rate limits.
  TRUST_PROXY_HOPS: blankAsUnset(
    z.coerce
      .number({ error: 'must be an integer' })
      .int('must be an integer')
      .min(0, 'must be between 0 and 10')
      .max(10, 'must be between 0 and 10')
      .default(0)
  ),
});

/**
 * Pure validation: no side effects, so it can be unit tested with plain objects.
 * @returns {{ ok: true, env: Readonly<object> } | { ok: false, issues: { variable: string, message: string }[] }}
 */
export function parseEnv(source) {
  const result = EnvSchema.safeParse(source);

  if (!result.success) {
    return {
      ok: false,
      issues: result.error.issues.map(issue => ({
        variable: String(issue.path[0]),
        message: issue.message,
      })),
    };
  }

  const data = result.data;

  return {
    ok: true,
    env: Object.freeze({
      nodeEnv: data.NODE_ENV,
      port: data.PORT,
      databaseUrl: data.DATABASE_URL,
      cookieSecret: data.COOKIE_SECRET,
      trustProxyHops: data.TRUST_PROXY_HOPS,
    }),
  };
}

export function formatEnvIssues(issues) {
  return [
    'Invalid environment configuration:',
    ...issues.map(issue => `  - ${issue.variable}: ${issue.message}`),
  ].join('\n');
}

const result = parseEnv(process.env);

if (!result.ok) {
  console.error(formatEnvIssues(result.issues));
  process.exit(1);
}

const env = result.env;

export default env;
