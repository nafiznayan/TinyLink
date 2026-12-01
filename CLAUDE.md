# CLAUDE.md

## Project overview

TinyLink is a production-grade URL-shortener REST API: users register, create short links
(random or custom codes, optional expiry), and get click analytics. Built with JavaScript (ESM),
Express 5 and PostgreSQL via Prisma 6.

The project is also a **learning project**: the owner is learning how a production-grade backend
is built, step by step. When you make a non-obvious decision, explain the trade-off briefly.

Development is **spec-driven**: every change starts as a spec in `.claude/specs/`. The roadmap
and the findings backlog (F01–F26) live in `.claude/specs/README.md`.

---

## Architecture

```
src/
├── server.js                 DB connect, listen, graceful shutdown
├── app.js                    middleware chain + router + error handler (exports app; no listen)
├── routes/index.js           mounts modules under /api/v1
├── config/
│   ├── env.js                the ONLY place that reads process.env
│   └── database.js           shared PrismaClient
├── common/
│   ├── errors/errorHandler.js   notFound + central error → JSON
│   ├── middleware/           checkAuth, requestValidator, requestId, rateLimiter
│   └── utils/                jwt-utils (RS256 sign/verify), short-code
└── modules/<module>/         auth | links | redirects
    ├── <module>-routes.js
    ├── <module>-controller.js
    ├── <module>-service.js
    └── <module>-validation.js   (Zod schemas)
prisma/schema.prisma, prisma/migrations/
tests/helpers/, tests/unit/, tests/specs/<spec-name>*.test.js
secretKeys/jwt-{private,public}.pem   (git-ignored, generated)
.claude/specs/                specs + roadmap + findings backlog
```

**Where things belong:**

- HTTP routing → `*-routes.js` only. Wire path → middleware (`checkAuth`, `requestValidator`) → controller
- Request/response handling → `*-controller.js`. Read validated input, call a service, send the response
- Business logic and all Prisma calls → `*-service.js`. No `req`/`res` here
- Input schemas → `*-validation.js` (Zod), applied with `requestValidator({ body, params, query })`.
  Validated query params are on `req.validated.query` (Express 5's `req.query` is read-only)
- Cross-cutting concerns → `src/common/middleware/`; shared helpers → `src/common/utils/`
- Layer rule: routes → controllers → services → Prisma. A layer only calls the one directly below

---

## Code style

- JavaScript ESM (`import`/`export`, `.js` extensions in import paths). camelCase functions and
  variables, PascalCase Zod schemas (`CreateLink`), kebab-case files `<module>-<layer>.js`
- Prettier is the source of truth (`.prettierrc.json`: single quotes, semicolons, width 100).
  A hook formats every file Claude writes
- async/await only. No `.then()` chains, no callbacks (except wrapping callback APIs in a Promise)
- Errors: throw `createHttpError(status, message)` from services; they reach `errorHandler`.
  Never send ad-hoc error responses from controllers
- Map Prisma errors in services (`P2002` unique → 409, `P2025` not found → 404)
- Ownership: resource-by-id queries filter by `{ id, userId }` in the Prisma `where`
- Never return the `password` field. Build a safe user object or omit it
- Config only via `src/config/env.js`. Never read `process.env` elsewhere; never hardcode secrets.
  Exceptions (tooling outside the app): `vitest.config.js`, `tests/helpers/global-setup.js` (runs
  before any app module), `scripts/`, and building env objects for child processes in tests
- Responses: `{ success: true, data }` on success, `{ success: false, error: { code, message } }`
  on failure (spec 02 formalizes this)

---

## Tech constraints

- **Express 5 only**, **PostgreSQL + Prisma only**. No second framework, DB, or ORM
- **No new npm packages** unless the active spec lists them under "New dependencies"
- Keep `package.json` and `package-lock.json` in sync (`npm install`, never edit the lockfile)
- Node 24+ (`engines`), pinned to 26 in `.nvmrc`
- Schema changes only via `npx prisma migrate dev --name <change>`. Never edit an applied migration

---

## Workflow

```
/create-spec <n> <name>          → clean-tree check, feature/<NN>-<slug> branch, spec draft
<owner reviews; Open questions resolved; Status → Approved>
Plan Mode (Shift+Tab ×2)         → Plan subagent designs; owner approves
Implement                        → follow this file + the spec
/test-feature <spec-name>        → tinylink-test-writer → tinylink-test-runner
/code-review-feature <spec-name> → security + quality reviewers in parallel → ask before fixing
/ship-feature                    → commit, PR, CI green, squash-merge, cleanup
```

- **Never implement a spec that isn't Approved.** If you find something mid-build, update the
  spec first and tell the owner.
- Findings discovered along the way go into the backlog in `.claude/specs/README.md`, not into
  the current diff (unless the active spec covers them).

## Subagent policy

- Use the built-in Explore subagent for codebase research before implementing a spec
- Use the built-in Plan subagent in plan mode
- Use tinylink-test-writer / tinylink-test-runner (via `/test-feature`) to verify every implementation
- Use tinylink-security-reviewer + tinylink-quality-reviewer in parallel (via `/code-review-feature`)

---

## Commands

```bash
npm install                      # setup
npm run dev                      # dev server (nodemon) on http://localhost:3000/api/v1
npm start                        # production start
npx prisma migrate dev --name x  # create + apply a migration (dev DB)
npx prisma studio                # browse the DB
docker compose up -d             # Docker Postgres on localhost:5433 (dev `tinylink` + `tinylink_test`)
npm test                         # full test suite (Vitest, test DB from .env.test)
npx vitest run tests/specs/<spec-name>   # one spec's tests
npx vitest run <path> -t "AC-3"  # one test by name
npm run test:coverage            # tests + coverage report
npm run lint / npm run format    # ESLint / Prettier
npm run check                    # lint + format check + tests, the same as CI
npm run db:test:prepare          # apply migrations to the test DB
npm run keys:generate            # create the RS256 key pair in secretKeys/
```

Notes:

- The owner's dev DB is a native Postgres on **5432** (`.env`); tests always use Docker on **5433**.
- Tests: helpers in `tests/helpers/` (`resetDb`, `createUser`, `loginAs`, `createLink`,
  `resetLoginRateLimit`). Each test file gets a fresh module graph, so the in-memory rate
  limiters (login 20/15 min, register 20/hour) reset per file; call `resetLoginRateLimit()` (resets
  both) if a file logs in or registers more often.
- Tests that need a different env (`NODE_ENV=production`, `TRUST_PROXY_HOPS`) live in their own
  file: `vi.stubEnv` → `vi.resetModules()` → dynamic imports only (see
  `tests/specs/01-security-hardening.production.test.js`). `env.js` is validated once per module graph.
- Forged-token helpers for security tests: `tests/helpers/tokens.js`.

---

## Implemented endpoints

All paths are prefixed with `/api/v1`. Every `POST`/`PUT`/`PATCH`/`DELETE` with
`Sec-Fetch-Site: cross-site` is rejected with 403 (`fetchMetadataGuard`, spec 01).

| Endpoint                   | Auth          | Status                                     |
| -------------------------- | ------------- | ------------------------------------------ |
| `GET /`                    | public        | Implemented                                |
| `GET /health`              | public        | Implemented (DB check comes in spec 04)    |
| `POST /auth/register`      | public        | Implemented (rate limited 20/hour)         |
| `POST /auth/login`         | public        | Implemented (rate limited)                 |
| `POST /auth/logout`        | public        | Implemented                                |
| `GET /auth/me`             | authenticated | Implemented                                |
| `POST /links`              | authenticated | Implemented                                |
| `GET /links`               | authenticated | Implemented (paginated)                    |
| `GET /links/:id`           | authenticated | Implemented                                |
| `PATCH /links/:id`         | authenticated | Implemented                                |
| `DELETE /links/:id`        | authenticated | Implemented                                |
| `GET /links/:id/analytics` | authenticated | Implemented (basic; redesigned in spec 06) |
| `GET /tinyLink/:shortCode` | public        | Implemented (moves to `/:code` in spec 05) |

**Do not change an endpoint's behavior unless the active spec targets it.** `/ship-feature`
updates this table at the end of every spec.

---

## Warnings and things to avoid

- **Never put Prisma calls in routes or controllers**
- **Never return stack traces, Prisma messages, or password hashes** in responses
- **Never log secrets, tokens, cookies, passwords, or auth request bodies**
- **Never install packages** mid-spec without flagging it
- **Never commit or edit `.env` or `secretKeys/`.** Add new variables to `.env.example`
- **Never edit an applied migration** in `prisma/migrations/`. Create a new one
- **Never run `prisma migrate reset`** or anything else that wipes the dev DB. Ask the owner
- The API runs on **port 3000** by default (`PORT` in `.env`). Don't change it
