# TinyLink Specs

TinyLink is built **spec-first**. Every non-trivial change starts as a spec here, gets reviewed,
and only then becomes tests and code. See the Workflow section in `CLAUDE.md` for the commands.

## The loop

```
/create-spec       SPEC     what & why, API contract, rules, acceptance criteria
(you)              REVIEW   challenge it, resolve Open questions → Status: Approved
Plan Mode          PLAN     Claude designs the implementation; you approve
(Claude)           BUILD    smallest code that satisfies the spec
/test-feature      TEST     tests written from the spec, run and diagnosed
/code-review-feature REVIEW security + quality reviewers in parallel
/ship-feature      SHIP     PR → CI green → squash-merge → Status: Implemented
```

Rules of thumb:

- **No code before Approved.** If you discover something mid-build, update the spec first.
- **Every rule is testable.** If you can't write a test for it, rewrite the rule.
- **Every acceptance criterion maps to a test**, named with its ID: `it('AC-3: …')`.
- **Non-goals matter.** They keep a spec small enough to finish.
- **One spec = one branch = one PR.** Branch: `feature/<NN>-<slug>`.

Status lifecycle: `Draft` → `Approved` → `In Progress` → `Implemented` (or `Superseded by NN`)

## Roadmap

| #   | Spec                                               | Status      |
| --- | -------------------------------------------------- | ----------- |
| 00  | [Engineering baseline](00-engineering-baseline.md) | Implemented |
| 01  | [Security hardening](01-security-hardening.md)     | Approved    |
| 02  | Error & response contract                          | —           |
| 03  | OpenAPI contract                                   | —           |
| 04  | Logging & health                                   | —           |
| 05  | Root-level redirect                                | —           |
| 06  | Analytics                                          | —           |
| 07  | Sessions (refresh tokens)                          | —           |
| 08  | Caching & distributed rate limits                  | —           |
| 09  | Deployment                                         | —           |

The order is deliberate: tests before fixes (so every fix is proven), the response contract
before new features (so they're built on it), and scale last (measure before you optimize).

## Findings backlog

From the initial review (2026-11-29). Each finding is assigned to the spec that will fix it.
`/create-spec` must address every finding assigned to its step; `/ship-feature` marks them ✅.

| ID  | Finding                                                                                                                    | Severity | Spec | Done |
| --- | -------------------------------------------------------------------------------------------------------------------------- | -------- | ---- | ---- |
| F01 | `jwt.verify` uses `algorithm` (ignored) instead of `algorithms: ['RS256']`                                                 | High     | 01   |      |
| F02 | `sameSite: 'none'` cookies in production with no CSRF protection                                                           | High     | 01   |      |
| F03 | `originalUrl` accepts any scheme (`javascript:`, `data:`, …)                                                               | High     | 01   |      |
| F04 | Env vars not validated; a missing `COOKIE_SECRET` fails silently                                                           | High     | 00   | ✅   |
| F05 | Errors leak internals: 500 messages/codes in prod; stack traces whenever NODE_ENV != production (show only in development) | High     | 02   |      |
| F06 | Register check-then-create race → raw Prisma `P2002` becomes a 500                                                         | Medium   | 01   |      |
| F07 | No `trust proxy` → wrong `req.ip` for rate limiting and click logs                                                         | Medium   | 01   |      |
| F08 | `checkAuth` reads a `role` that tokens never carry                                                                         | Medium   | 01   |      |
| F09 | Redirect awaits a DB write before responding                                                                               | Medium   | 05   |      |
| F10 | Redirect lives under `/api/v1/tinyLink`; no reserved short codes                                                           | Medium   | 05   |      |
| F11 | Raw IP addresses stored (personal data, no retention policy)                                                               | Medium   | 06   |      |
| F12 | Login timing reveals registered emails; `/register` not rate limited                                                       | Medium   | 01   |      |
| F13 | No session revocation; a stolen JWT is valid for 24h                                                                       | Medium   | 07   |      |
| F14 | JWT keys read from disk relative to CWD                                                                                    | Medium   | 09   |      |
| F15 | Inconsistent response envelope; analytics reuses `ListLinks` schema                                                        | Low      | 02   |      |
| F16 | `/health` doesn't check the database                                                                                       | Low      | 04   |      |
| F17 | Shutdown: no timeout, keep-alive connections can hang it, SIGINT/SIGTERM ignored while DB connects                         | Low      | 04   |      |
| F18 | No tests, linting, CI, README, or local DB setup                                                                           | High     | 00   | ✅   |
| F19 | Prettier not applied consistently; `.prettierignore` has a foreign entry                                                   | Low      | 00   | ✅   |
| F20 | Dead code: commented `analytics/` module, stray comment, unused `router`                                                   | Low      | 00   | ✅   |
| F21 | `prisma` / `@prisma/client` version drift                                                                                  | Low      | 00   | ✅   |
| F22 | `morgan('dev')` logging: unstructured, no request ID                                                                       | Medium   | 04   |      |
| F23 | `click.country` is never populated                                                                                         | Low      | 06   |      |
| F24 | Redundant `try/catch → next(error)` in every controller (Express 5 does it)                                                | Low      | 02   |      |
| F25 | Upgrade Prisma 6 → 7 (breaking major: driver adapters, new generator)                                                      | Low      | —    |      |
| F26 | `npm audit`: high in zod, body-parser (non-breaking fixes); Prisma toolchain needs F25                                     | High     | 01   |      |
