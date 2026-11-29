// Safety net: test helpers TRUNCATE tables, so they must never run against a real database.
// A database whose name doesn't end in `_test` is refused.
export function assertTestDatabaseUrl(url) {
  let dbName;
  try {
    dbName = new URL(url).pathname.slice(1);
  } catch {
    throw new Error('Refusing to run tests: DATABASE_URL is missing or not a valid URL.');
  }

  if (!dbName.endsWith('_test')) {
    throw new Error(
      `Refusing to run tests against database "${dbName}": its name must end in "_test". ` +
        'Check .env.test, or unset DATABASE_URL in your shell.'
    );
  }
}
