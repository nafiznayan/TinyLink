# TinyLink

A production-grade URL-shortener REST API. Users register, create short links (random or custom
codes, optional expiry), and get click analytics.

**Stack:** Node.js (ESM) · Express 5 · PostgreSQL · Prisma 6 · Zod · JWT (RS256) in a signed
httpOnly cookie · Vitest + Supertest

## Prerequisites

- **Node.js 24+.** The repo pins 26 in `.nvmrc`; with nvm, run `nvm use`.
- **Docker** (Docker Desktop on Windows/macOS) for the local Postgres.

## Setup

```bash
git clone https://github.com/nafiznayan/TinyLink.git
cd TinyLink
npm ci

# 1. Environment
cp .env.example .env
#    Then set COOKIE_SECRET in .env to at least 32 random characters:
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"

# 2. Database: Postgres 17 on localhost:5433, with `tinylink` (dev) and `tinylink_test` databases
docker compose up -d
npx prisma migrate deploy

# 3. JWT signing keys (written to secretKeys/, which is git-ignored)
npm run keys:generate

# 4. Run
npm run dev
curl http://localhost:3000/api/v1/health
```

If any variable in `.env` is missing or invalid, the app refuses to start and lists every problem.

### Configuration

| Variable           | Required | Default       | Notes                                                       |
| ------------------ | -------- | ------------- | ----------------------------------------------------------- |
| `DATABASE_URL`     | yes      |               | `postgresql://…`                                            |
| `COOKIE_SECRET`    | yes      |               | At least 32 characters; signs the auth cookie               |
| `NODE_ENV`         | no       | `development` | `development`, `test` or `production`                       |
| `PORT`             | no       | `3000`        |                                                             |
| `TRUST_PROXY_HOPS` | no       | `0`           | Number of proxies/load balancers in front of the app (0–10) |

**Choosing `TRUST_PROXY_HOPS`:** leave it at `0` if clients connect straight to the app. Behind one
load balancer (most hosting platforms), set `1`. It decides which `X-Forwarded-For` entry is the
real client IP, which the rate limiters and click logs rely on. Setting it **higher** than the real
number of proxies lets clients spoof their IP and dodge rate limits.

## Scripts

| Command                   | What it does                                                    |
| ------------------------- | --------------------------------------------------------------- |
| `npm run dev`             | Dev server with auto-reload on http://localhost:3000/api/v1     |
| `npm start`               | Production start                                                |
| `npm test`                | Full test suite against the test database                       |
| `npm run test:watch`      | Tests in watch mode                                             |
| `npm run test:coverage`   | Tests + coverage report (`coverage/index.html`)                 |
| `npm run lint`            | ESLint                                                          |
| `npm run format`          | Prettier: format everything                                     |
| `npm run check`           | Lint + format check + tests, exactly what CI runs               |
| `npm run db:migrate`      | Create and apply a migration on the dev DB (`-- --name <name>`) |
| `npm run db:test:prepare` | Apply migrations to the test DB (tests also do this themselves) |
| `npm run keys:generate`   | Create the RS256 key pair (`-- --force` to replace it)          |

## Testing

Tests run against a real Postgres database, `tinylink_test`, configured in the committed
`.env.test`. Every test starts from empty tables. As a safety net, the run refuses to start if
`DATABASE_URL` points at a database whose name doesn't end in `_test`.

```bash
docker compose up -d                                       # once
npm test                                                   # everything
npx vitest run tests/specs/00-engineering-baseline         # one spec's tests
npx vitest run tests/unit/env.test.js -t "AC-6"            # one test by name
```

## API

All endpoints live under `/api/v1`. See the endpoint table in [`CLAUDE.md`](CLAUDE.md).

## Project layout

```
src/
  app.js, server.js         Express app (exported for tests) and the process entry point
  config/                   validated env (the only place that reads process.env), Prisma client
  common/                   middleware (auth, validation, rate limiting), errors, utils
  modules/<module>/         auth | links | redirects: routes → controller → service → Prisma
prisma/                     schema and migrations
tests/                      helpers/, unit/, specs/<spec-name>.*.test.js
.claude/specs/              specs, roadmap and findings backlog
```

## How this project is developed

TinyLink is built **spec-first**: every change starts as a spec in [`.claude/specs/`](.claude/specs/README.md),
gets reviewed, then becomes tests and code on its own branch and PR. The roadmap and the backlog of
known issues are in [`.claude/specs/README.md`](.claude/specs/README.md).

## Troubleshooting

- **Port 5433 already in use / you run Postgres natively.** Docker uses host port 5433 so it
  doesn't clash with a native Postgres on 5432. To use your native Postgres for development, point
  `DATABASE_URL` in `.env` at it. Tests always use the Docker database on 5433.
- **`database "tinylink_test" does not exist`.** The init script only runs when the Docker
  volume is first created. Recreate it with `docker compose down -v && docker compose up -d`
  (this deletes the Docker databases' data).
- **`Invalid environment configuration` at startup.** Fix the variables it lists in `.env`.
  `COOKIE_SECRET` must be at least 32 characters.
- **`ENOENT ... secretKeys/jwt-private.pem`.** Run `npm run keys:generate`.
