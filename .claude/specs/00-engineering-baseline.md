# Spec 00: Engineering Baseline

| Field      | Value                           |
| ---------- | ------------------------------- |
| Status     | Approved                        |
| Created    | 2026-11-29                      |
| Fixes      | F04, F18, F19, F20, F21         |
| Depends on | —                               |
| Branch     | feature/00-engineering-baseline |

## Overview

TinyLink has working auth, link CRUD and redirects, but no safety net: **no tests, no linter, no
CI, no README, and no reproducible local database** (F18). Every later spec says "prove it with a
test", which is impossible today. Configuration is also unchecked: `src/config/env.js` reads
`process.env` without validation, so if `COOKIE_SECRET` is missing the server starts and every
authenticated request fails with a confusing 401 (F04). This spec adds no features. It builds the
workshop every later spec is built in, and locks in today's behavior with characterization tests
so later refactors can't silently break it.

## Goals

1. `docker compose up -d` starts a local Postgres matching CI, with dev and test databases, on
   host port **5433** (so it never collides with a native Postgres on 5432).
2. `npm test` runs the whole suite against a real, isolated test database.
3. Lint and format rules are enforced by tooling, not memory.
4. Every push and PR runs lint, format check and tests in GitHub Actions.
5. The app refuses to start with invalid config and says exactly what's wrong.
6. A new developer goes from `git clone` to a running API by following the README.
7. Characterization tests cover the main flows: auth, link CRUD, redirect.

## Non-goals

- Fixing security findings (F01–F03, F06–F08, F12): spec **01**, which needs these tests first.
- Changing the response envelope or the error format: spec **02**.
- Structured logging, health checks: spec **04**.
- A production Dockerfile for the app: spec **09**. Docker here is only for local Postgres.
- Coverage thresholds. Coverage is _reported_ here; a gate comes in 01.
- Pre-commit hooks (husky/lint-staged). CI is the source of truth for now.

## Endpoints

No endpoint changes.

## Database changes

No schema changes. A second database, `tinylink_test`, is created by the docker-compose init
script and migrated with `prisma migrate deploy`.

## Behavior rules

- **R1.** On startup, `src/config/env.js` validates the environment with Zod:

  | Variable        | Rule                                                   | Default       |
  | --------------- | ------------------------------------------------------ | ------------- |
  | `NODE_ENV`      | `development` \| `test` \| `production`                | `development` |
  | `PORT`          | integer 1–65535                                        | `3000`        |
  | `DATABASE_URL`  | required; starts with `postgresql://` or `postgres://` | —             |
  | `COOKIE_SECRET` | required; at least 32 characters                       | —             |

- **R2.** On validation failure the process prints **every** invalid variable (name + reason,
  **never the value**) and exits with code 1. The exported config object is frozen.
- **R3.** `process.env` is read **only** in `src/config/env.js`. `auth-controller.js` and
  `errorHandler.js` switch to `env.nodeEnv`.
- **R4.** The test run aborts before touching data if `DATABASE_URL`'s database name doesn't end in `_test`.
- **R5.** Each test starts from empty `Click`, `Link` and `User` tables.
- **R6.** `npm run keys:generate` creates an RS256 key pair in `secretKeys/` using Node's `crypto`
  (cross-platform, no `openssl`). It refuses to overwrite existing keys without `--force`.
- **R7.** `npm run check` runs exactly what CI runs: lint, format check, tests.

## Design decisions

| Decision         | Chosen                                                                          | Alternatives                         | Why                                                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Node version     | **≥24** (`engines`), `.nvmrc` = **26** (Active LTS)                             | stay on 20                           | Node 20 reached end-of-life in April 2026 and gets no security patches; 24 is still in maintenance LTS, so it's allowed              |
| Local Postgres   | **Docker on host port 5433**                                                    | Docker on 5432, native only          | A native Postgres often already owns 5432; 5433 avoids the clash and CI maps the same port so `.env.test` works everywhere           |
| Line endings     | **LF everywhere** via `.gitattributes`                                          | per-developer `core.autocrlf`        | Files were committed as CRLF; Linux CI + Prettier's `endOfLine: lf` would flag every file. A repo-level rule fixes it for everyone   |
| Test runner      | **Vitest**                                                                      | Jest, `node:test`                    | Native ESM (this repo is `"type": "module"`); Jest still needs experimental flags for ESM                                            |
| HTTP testing     | **Supertest** on the exported `app`                                             | real server + fetch                  | No ports, no startup races; `app.js` already exports `app` without `listen()`                                                        |
| Test DB          | **Real Postgres**                                                               | mocking Prisma                       | Most risk is in queries, unique constraints and cascades. Mocks would hide exactly those bugs                                        |
| Isolation        | **TRUNCATE before each test**, serial files                                     | transaction rollback, Testcontainers | Rollback fights the app's own `$transaction`s; Testcontainers is slow and heavy on Windows. Truncate is simple and fast at this size |
| Lint             | **ESLint 10 flat config** + `@eslint/js` recommended + `eslint-config-prettier` | Biome                                | ESLint is the ecosystem standard; the prettier config stops lint and format from fighting                                            |
| Prisma version   | **Stay on 6**, align CLI + client to `^6.19.3`                                  | upgrade to Prisma 7                  | 7 is a breaking major (driver adapters, new generator). That's its own change, tracked as F25                                        |
| Test file layout | `tests/specs/<spec>.<area>.test.js`                                             | per-module folders                   | Matches the workflow: each spec's tests can be run alone (`/test-feature`)                                                           |

## Files to change

- `package.json`: `engines.node >=24`; scripts (below); devDependencies; remove the unused `router` dependency; align `prisma` and `@prisma/client` versions (F21)
- `src/config/env.js`: Zod validation (R1, R2)
- `src/modules/auth/auth-controller.js`, `src/common/errors/errorHandler.js`: use `env.nodeEnv` (R3)
- `src/app.js`: remove the stray `//app.use('/tinyLink', redirect);` comment (F20)
- `prisma.config.ts`: remove the commented-out block and the `datasource` key (F20). The URL
  stays in `schema.prisma`; keep `import 'dotenv/config'`, because Prisma stops loading `.env`
  itself when a config file exists
- `.prettierignore`: remove the foreign `sasthotech-hospital-backend-v1.js` entry; add `package-lock.json` (F19)
- `.gitignore`: add `!.env.test` (`.claude/tmp/` and `.claude/settings.local.json` were added during workflow setup)
- `.env.example`: Docker port 5433; document the `COOKIE_SECRET` length requirement + generator
- Every tracked file: a one-off Prettier pass + LF normalization, in its own `style:` commit (F19)

## Files to create

- `.nvmrc`: `26`
- `.gitattributes`: `* text=auto eol=lf`
- `eslint.config.js`: flat config, Node globals, Prettier compatibility
- `vitest.config.js`: `fileParallelism: false`, global setup, `.env.test` loading, coverage (v8)
- `docker-compose.yml`: `postgres:17` on host port 5433, healthcheck, named volume, init script
- `docker/postgres/init.sql`: creates `tinylink_test`
- `.env.test`: throwaway values pointing at `localhost:5433/tinylink_test` (committed, no real secrets)
- `scripts/generate-keys.js`: R6; `--out <dir>` overrides the target folder (used by its test)
- `tests/helpers/test-db-guard.js`: `assertTestDatabaseUrl(url)` (R4)
- `tests/helpers/global-setup.js`: `_test` guard (R4) + `prisma migrate deploy`
- `tests/unit/test-db-guard.test.js` (AC-4), `tests/unit/generate-keys.test.js` (AC-5)
- `tests/helpers/db.js`: `resetDb()` (R5), Prisma disconnect
- `tests/helpers/factories.js`: `createUser()`, `loginAs()` (returns a cookie-carrying agent), `createLink()`
- `tests/unit/env.test.js`, `tests/unit/short-code.test.js`
- `tests/specs/00-engineering-baseline.auth.test.js`, `.links.test.js`, `.redirects.test.js`
- `.github/workflows/ci.yml`
- `README.md`
- Delete: `src/modules/analytics/` (commented-out duplicate of working code in `link-service.js`) (F20)

### npm scripts

| Script            | Command                                                                            |
| ----------------- | ---------------------------------------------------------------------------------- |
| `lint`            | `eslint .`                                                                         |
| `format`          | `prettier --write .`                                                               |
| `format:check`    | `prettier --check .`                                                               |
| `test`            | `vitest run`                                                                       |
| `test:watch`      | `vitest`                                                                           |
| `test:coverage`   | `vitest run --coverage`                                                            |
| `db:migrate`      | `prisma migrate dev`                                                               |
| `db:test:prepare` | `dotenv run --override -f .env.test -- prisma migrate deploy` (always the test DB) |
| `keys:generate`   | `node scripts/generate-keys.js`                                                    |
| `check`           | `npm run lint && npm run format:check && npm test`                                 |

## New dependencies

All dev-only:

| Package                  | Why                                                               |
| ------------------------ | ----------------------------------------------------------------- |
| `vitest`                 | test runner (see Design decisions)                                |
| `@vitest/coverage-v8`    | coverage reports using V8's built-in coverage, no instrumentation |
| `supertest`              | in-process HTTP assertions against `app`                          |
| `eslint`, `@eslint/js`   | linting                                                           |
| `globals`                | Node global variables for ESLint's flat config                    |
| `eslint-config-prettier` | disables ESLint rules that conflict with Prettier                 |

`dotenv` (already installed) loads `.env.test` in the Vitest config, and its built-in CLI
(`dotenv run`) loads it for `db:test:prepare`. `prisma` (already a devDependency) is bumped to
match `@prisma/client`. `router` is removed.

## Rules for implementation

- Layer rule: routes → controllers → services → Prisma. No Prisma outside services
- Validate every body/params/query with Zod via `requestValidator`
- Errors are thrown as `http-errors` and reach `errorHandler`
- Config only via `src/config/env.js`; new variables added to `.env.example`
- Never edit an applied migration
- No new packages beyond the list above
- **Characterization tests describe current behavior, even where it's flawed.** Don't fix bugs
  here. Where a test pins behavior a later spec will change, add
  `// changes in spec 01 (F02)`-style comments
- The Prettier-only pass is its own commit, so real changes don't hide in a formatting diff
- No edits to existing `src/` files or `prisma.config.ts` before the `style:` commit (the format
  hook rewrites whole files on edit)
- Commit order: spec update → tooling + config → `style:` Prettier/LF pass → dead-code removal →
  env validation → tests → CI → README. Each commit leaves the repo working
- CI triggers on pushes to `main` and on pull requests (not every push, which would run PRs twice)

## Acceptance criteria

**Tooling**

- **AC-1:** Given a fresh clone with Docker and Node 24+, when the README steps are followed, then `npm run dev` starts and `GET /api/v1/health` returns 200.
- **AC-2:** Given the repo, when `npm run lint` and `npm run format:check` run, then both exit 0.
- **AC-3:** Given a pull request, when CI runs, then lint, format check and tests execute and the PR shows their status.
- **AC-4** (R4): Given `DATABASE_URL` names a database without `_test`, when `npm test` runs, then it aborts before touching data.
- **AC-5** (R6): Given keys already exist, when `npm run keys:generate` runs without `--force`, then it exits non-zero and the keys are unchanged.

**Configuration (F04)**

- **AC-6** (R1, R2): Given `COOKIE_SECRET` is missing, then startup exits with code 1 and the output names `COOKIE_SECRET`.
- **AC-7** (R1): Given `COOKIE_SECRET` is shorter than 32 characters, then startup fails the same way.
- **AC-8** (R2): Given several invalid variables, then all of them are reported in one run.
- **AC-9** (R2): Given a validation failure, then no variable _value_ appears in the output.
- **AC-10** (R1): Given only `DATABASE_URL` and `COOKIE_SECRET` are set, then `NODE_ENV` is `development` and `PORT` is `3000`.

**Characterization: auth**

- **AC-11:** Register with valid data → 201; the body has `id`, `name`, `email` and no `password`.
- **AC-12:** Register with an already-used email → 409.
- **AC-13:** Register with an invalid email or a password under 6 characters → 422.
- **AC-14:** Login with correct credentials → 200 and a `token` cookie with `HttpOnly`.
- **AC-15:** Login with a wrong password, or an unknown email → 401 with the same message.
- **AC-16:** `GET /auth/me` without a cookie → 401; with a valid cookie → 200, no `password`.
- **AC-17:** Logout → 200 and the `token` cookie is cleared.

**Characterization: links**

- **AC-18:** Create without `shortCode` → 201; the code is 7 characters from `[0-9A-Za-z]`.
- **AC-19:** Create with a free custom `shortCode` → 201 with that code; with a taken one → 409.
- **AC-20:** Create with `expiresAt` in the past → 422.
- **AC-21:** `GET /links?page=2&limit=1` with 3 links → 1 link, `total: 3`, `totalPages: 3`, newest first.
- **AC-22:** User A reading, updating or deleting user B's link → 404, and B's link is unchanged.
- **AC-23:** `PATCH` with an empty body → 422; with `isActive: false` → 200 and persisted.
- **AC-24:** `DELETE` → 200, and the link and its clicks are gone (cascade).
- **AC-25:** Any `/links` route without a cookie → 401.

**Characterization: redirects**

- **AC-26:** Active link → 302 to `originalUrl`, and exactly one `Click` row with the user agent and referer.
- **AC-27:** Disabled link → 410; expired link → 410; unknown code → 404. No `Click` row is created.

**Unit**

- **AC-28:** `generateShortCode()` returns 7 characters by default and `n` characters for `generateShortCode(n)`, only `[0-9A-Za-z]`.

## Tests to write

File(s): `tests/unit/{env,short-code,test-db-guard,generate-keys}.test.js`,
`tests/specs/00-engineering-baseline.{auth,links,redirects}.test.js`

### Unit tests

| Function                       | Input                            | Expected                                | AC    |
| ------------------------------ | -------------------------------- | --------------------------------------- | ----- |
| env schema (exported parse fn) | missing `COOKIE_SECRET`          | error naming `COOKIE_SECRET`            | AC-6  |
| env schema                     | 10-char secret                   | error                                   | AC-7  |
| env schema                     | 3 bad vars                       | 3 issues reported                       | AC-8  |
| env schema                     | bad vars with distinctive values | the message contains none of the values | AC-9  |
| env schema                     | minimal valid env                | defaults applied                        | AC-10 |
| `generateShortCode`            | none / `12`                      | length 7 / 12, charset only             | AC-28 |
| `assertTestDatabaseUrl`        | `…/tinylink`, `…/tinylink_test`  | throws / passes                         | AC-4  |
| `generate-keys.js --out <tmp>` | run twice, then with `--force`   | 0, then 1 with files unchanged, then 0  | AC-5  |

The env module exposes a pure `parseEnv(source)` function so it can be tested without
`process.exit`. The exit itself is covered by one test that spawns a child Node process importing
`src/config/env.js` with a minimal env and `DOTENV_PATH` pointing at a nonexistent file.
Otherwise `import 'dotenv/config'` would fill the missing variable from the real `.env` and the
test would pass for the wrong reason (AC-6).

### Endpoint tests

As listed in AC-11 to AC-27: each checks the status code, the body shape, and the DB state after the request.

## Security & privacy

- `.env.test` contains only throwaway values; reviewed in the PR.
- Keys generated in CI are ephemeral and never uploaded as artifacts.
- `secretKeys/` stays git-ignored; the private key is written with mode `0600` where supported.
- The `_test` guard (R4) protects developer data from the truncating test helpers.
- The env validation error output never prints values (R2, AC-9), so secrets don't end up in CI logs.

## Rollout

- Developers must use Node 24+ (`.nvmrc`: 26) and run `docker compose up -d`. A developer with
  a native Postgres on 5432 can keep their dev DB there; tests always use Docker on 5433.
- The first `style:` commit rewrites line endings repo-wide; rebase any open branches after it.
- `COOKIE_SECRET` must now be at least 32 characters. A shorter secret stops the app from
  starting (intended). Existing cookies signed with the old secret become invalid, so users
  log in again.
- No schema changes. Rollback: revert the PR.

## Definition of done

- [ ] `npm run check` passes locally
- [ ] CI is green on the PR
- [ ] All 28 acceptance criteria have passing tests (AC-1 and AC-3 verified manually or by CI)
- [ ] Following the README on a clean clone reaches a running API (AC-1)
- [ ] `src/modules/analytics/` is gone, `router` is removed, Prisma versions match
- [ ] `grep -r "process.env" src/` only matches `src/config/env.js`
- [ ] CLAUDE.md "Commands" updated (the spec 00 block is no longer "not available yet")
- [ ] F04, F18–F21 marked ✅ in `.claude/specs/README.md`

## Open questions

All resolved 2026-11-29:

- [x] **Node 24.** Yes, require Node 24+. The developer installed Node 26 (Active LTS since
      October 2026), so `.nvmrc` pins 26 and `engines` allows `>=24`.
- [x] **Postgres port** (found during planning). A native Postgres already owns 5432, so Docker
      uses 5433 for dev + test databases; the developer's own dev DB stays on 5432.
- [x] **`.env.test` committed?** Yes. It holds throwaway values only, so CI and new clones work
      with no manual steps.
- [x] **Pinned flawed behavior.** Agreed. Characterization tests pin today's behavior; spec 01
      updates AC-14/AC-15 tests deliberately, so the behavior change is visible in its diff.
