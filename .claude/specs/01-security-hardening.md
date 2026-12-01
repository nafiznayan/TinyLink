# Spec 01: Security Hardening

| Field      | Value                                  |
| ---------- | -------------------------------------- |
| Status     | Implemented                            |
| Created    | 2026-12-01                             |
| Fixes      | F01, F02, F03, F06, F07, F08, F12, F26 |
| Depends on | 00-engineering-baseline                |
| Branch     | feature/01-security-hardening          |

## Overview

Spec 00 gave TinyLink a test suite that pins today's behavior. This spec uses it to close the
security gaps found in the initial review, each proven by a test that fails first:

- JWT verification doesn't actually pin RS256, because `jwt.verify` is passed the ignored
  singular `algorithm` option (`src/common/utils/jwt-utils.js:27`) (F01).
- In production the auth cookie is `SameSite=None` with no CSRF protection
  (`src/modules/auth/auth-controller.js:42-48`) (F02).
- `originalUrl` accepts `javascript:`, `data:` and `file:` URLs and has no length limit
  (`src/modules/links/link-validation.js:4,32`) (F03).
- A duplicate registration race reaches a raw Prisma `P2002`, which becomes a 500 with
  `code: "P2002"` and Prisma's message in the body (`src/modules/auth/auth-service.js:8-26`) (F06).
- Without `trust proxy`, every client behind a load balancer shares one IP, so the login rate
  limit is effectively global and click IPs are wrong (F07).
- `checkAuth` carries a role check that can never run: tokens have no `role` claim and users have
  no role column (`src/common/middleware/checkAuth.js:12-22`) (F08).
- Login skips bcrypt for unknown emails, so response timing reveals which emails are registered,
  and `/auth/register` has no rate limit (`auth-service.js:38-40`) (F12).
- `npm audit` reports high-severity issues in `zod` and `body-parser` that have non-breaking
  fixes (F26).

## Goals

- Tokens are accepted only if they're RS256-signed by our key, for our issuer and audience, and not expired.
- A malicious website can't make a logged-in user's browser change their data.
- Short links can only point to `http(s)` URLs.
- Duplicate registrations never produce a 500, even under a race.
- Client IPs are correct behind a configured number of proxies.
- Login timing doesn't reveal whether an email is registered; registration is rate limited.
- No high-severity vulnerabilities with a non-breaking fix remain in production dependencies.
- CI fails if test coverage drops below the current baseline.

## Non-goals

- The error envelope, hiding Prisma messages and stack traces (F05): spec **02**. This spec only
  stops the `P2002` _path_ in registration.
- Session revocation and refresh tokens (F13): spec **07**. The token lifetime stays 1 day.
- Blocking links that point back to TinyLink itself (redirect loops): spec **05**, once there's a
  configured public base URL.
- Phishing/malware URL screening (e.g. Safe Browsing): not planned yet.
- Prisma-toolchain audit findings: they need the Prisma 7 upgrade (F25).
- CORS. There's no browser frontend yet, and without CORS headers browsers already refuse
  cross-origin reads. Revisit when a frontend exists (see Open questions).
- An `npm audit` step in CI: it would fail on the Prisma findings until F25.

## Endpoints

- `POST /api/v1/auth/register` **(changed)**. Auth: public
  - Concurrent duplicate emails: before → one 201 and one **500** `{ code: "P2002", … }`;
    after → one 201 and one **409** `{ "success": false, "error": { "code": "CONFLICT", "message": "Email is already registered" } }`
  - New: **429** after 20 registrations per hour per client IP
    `{ "success": false, "error": { "code": "RATE_LIMITED", "message": "Too many registration attempts. Please try again later." } }`
- `POST /api/v1/auth/login` **(changed)**
  - `Set-Cookie`: before → `SameSite=None; Secure` in production, `SameSite=Lax` otherwise;
    after → `SameSite=Strict` in every environment, `Secure` in production. Still `HttpOnly`, signed, 1 day.
  - Responses and messages unchanged; unknown-email and wrong-password take similar time.
- `POST /api/v1/auth/logout` **(changed)**: clears the cookie with the same attributes as login.
- `POST /api/v1/links`, `PATCH /api/v1/links/:id` **(changed)**: `originalUrl` must be an
  `http:` or `https:` URL with a host, at most 2048 characters. Otherwise **422**
  `{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "originalUrl: Must be an http or https URL" } }`
  (or `"originalUrl: Must be at most 2048 characters"` for an over-long URL)
- **Every state-changing request** (`POST`, `PUT`, `PATCH`, `DELETE`) **(changed)**: a browser
  request marked `Sec-Fetch-Site: cross-site` gets **403**
  `{ "success": false, "error": { "code": "FORBIDDEN", "message": "Cross-site request rejected" } }`.
  Requests without the header (curl, servers, mobile apps) are unaffected.
- All authenticated endpoints **(changed)**: tokens without the new `iss`/`aud` claims are
  rejected with 401, so existing sessions end once (users log in again).

## Database changes

No database changes.

## Behavior rules

**Tokens (F01)**

- **R1.** `verifyToken` accepts only tokens with `alg: RS256`, `iss: "tinylink"`, `aud: "tinylink-api"`,
  and a **present**, unexpired `exp`. Anything else (HS256, RS384/RS512, `none`, wrong issuer or
  audience, missing or past `exp`, tampered) → 401.
  _Planning note:_ jsonwebtoken 9 already rejects HS256 and `none` for an RSA key, but today it
  **accepts RS512 tokens and tokens with no `exp`**. Those two cases are the ones that fail first.
- **R2.** `signToken` always signs with RS256, `iss` and `aud`; callers can't override the algorithm.

**Cookies & CSRF (F02)**

- **R3.** The `token` cookie is `HttpOnly`, signed, `SameSite=Strict`, and `Secure` when
  `NODE_ENV=production`. Logout clears it with identical attributes.
- **R4.** A `POST`/`PUT`/`PATCH`/`DELETE` request with header `Sec-Fetch-Site: cross-site` is
  rejected with 403 before any route handler runs. `same-origin`, `same-site`, `none`, or no
  header are allowed.

**URLs (F03)**

- **R5.** `originalUrl` (create and update) must parse as a URL with protocol `http:` or `https:`
  and a non-empty hostname, and be at most 2048 characters after trimming.

**Registration (F06, F12)**

- **R6.** Registration relies on the database unique constraint instead of a pre-check: a `P2002`
  on `email` becomes 409 "Email is already registered". Two concurrent registrations with the
  same email produce exactly one 201 and one 409, and one user row.
- **R7.** `POST /auth/register` is limited to 20 requests per hour per client IP → 429 `RATE_LIMITED`.

**Login timing (F12)**

- **R8.** Login runs a bcrypt comparison on every attempt: against the user's hash, or, for an
  unknown email, against a fixed dummy hash with the same cost (12). The response for both
  failures is identical: 401 "Invalid login".

**Proxies (F07)**

- **R9.** New env var `TRUST_PROXY_HOPS`: integer 0–10, default 0. Express's `trust proxy` is set
  to `false` when 0, else to the hop count. With N > 0, `req.ip` (click logs and both rate
  limiters) comes from `X-Forwarded-For`; with 0, that header is ignored.

**Auth middleware (F08)**

- **R10.** `checkAuth()` takes no arguments and sets `req.user = { userId }`. The unused role
  branch is removed.

**Dependencies & quality gates (F26)**

- **R11.** `zod`, `body-parser` and `ip-address` are updated to patched versions with
  non-breaking `npm audit fix` (never `--force`). `npm audit --omit=dev` then lists only
  findings whose fix requires Prisma 7.
- **R12.** Vitest enforces coverage thresholds (statements, lines, functions ≥ 80%, branches ≥ 70%),
  so `npm run test:coverage` and CI fail below the baseline set in spec 00.

## Design decisions

| Decision       | Chosen                                                            | Alternatives                                                  | Why                                                                                                                                                                                                                                                                                                                                       |
| -------------- | ----------------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CSRF defense   | `SameSite=Strict` + Fetch Metadata check (`Sec-Fetch-Site`)       | CSRF tokens (double-submit), `SameSite=Lax` only              | With no cross-site frontend, Strict means browsers never attach the cookie to requests started by another site. The Fetch Metadata check is a second layer, needs no client changes or token plumbing, and all current browsers send it. CSRF tokens are only needed if a frontend on another site must send the cookie (Open question 1) |
| Why not `Lax`  | Strict                                                            | Lax                                                           | Lax still sends the cookie on top-level cross-site GET navigations. That's harmless for our GETs today, but Strict costs us nothing because the API has no pages a user navigates to                                                                                                                                                      |
| Token claims   | Add `iss` + `aud`, pin `algorithms`                               | Pin algorithms only                                           | `iss`/`aud` make tokens useless to any other service that might share keys later. The cost is one forced re-login on deploy                                                                                                                                                                                                               |
| Register race  | Drop the pre-check; map `P2002`                                   | Keep pre-check + also catch `P2002`; serializable transaction | The unique constraint is the only race-free check. A pre-check is a second code path that can disagree with it. Same pattern `link-service.js` already uses for short codes                                                                                                                                                               |
| Login timing   | Dummy bcrypt hash for unknown emails                              | Fixed artificial delay; ignore                                | bcrypt time dominates the request. A fake delay never matches real bcrypt timing across machines, while comparing against a same-cost hash does                                                                                                                                                                                           |
| Proxy config   | Hop count (`TRUST_PROXY_HOPS`)                                    | `trust proxy: true`; IP/subnet lists                          | `true` trusts any `X-Forwarded-For`, so clients could spoof their IP and dodge rate limits. A hop count matches how deployments are described ("one load balancer") and is easy to validate                                                                                                                                               |
| URL validation | Zod `z.url({ protocol: /^https?$/, hostname: … })` + `.max(2048)` | Hand-written regex; WHATWG `URL` in a refine                  | Zod 4 has this built in (checked in `node_modules/zod/v4/core`). Regex URL validation is a classic source of bypasses                                                                                                                                                                                                                     |
| Roles          | Remove                                                            | Add a `role` column now                                       | No feature needs roles. Unused auth code is attack surface and confuses readers. A future admin spec can add roles with tests                                                                                                                                                                                                             |
| Audit fixes    | `npm audit fix` only                                              | `--force`, or overrides                                       | `--force` would jump to Prisma 7 (breaking), which deserves its own spec (F25)                                                                                                                                                                                                                                                            |

## Files to change

- `src/common/utils/jwt-utils.js`: pin `algorithms: ['RS256']`, add `issuer`/`audience` to sign and verify; options can't override `algorithm` (R1, R2)
- `src/modules/auth/auth-service.js`: drop the register pre-check, map `P2002` → 409 (R6); dummy-hash comparison for unknown emails (R8)
- `src/modules/auth/auth-controller.js`: shared cookie options `{ httpOnly, signed, sameSite: 'strict', secure: isProd }` for login and logout (R3)
- `src/modules/auth/auth-routes.js`: add `registerRateLimiter` to `/register` (R7)
- `src/common/middleware/rateLimiter.js`: add `registerRateLimiter` (20/hour) (R7)
- `src/common/middleware/checkAuth.js`: remove the `types` parameter and role logic (R10)
- `src/modules/links/link-validation.js`: shared `OriginalUrl` schema for create and update (R5)
- `src/config/env.js`: add `TRUST_PROXY_HOPS` (R9)
- `src/app.js`: `app.set('trust proxy', …)` before any middleware; mount the Fetch Metadata guard
  after `requestId` and **before** `express.json`, so cross-site bodies are never parsed (R4, R9)
- `.env.example`: document `TRUST_PROXY_HOPS`
- `.env.test`: `TRUST_PROXY_HOPS=0`, so a developer's `.env` can't change test behavior
- `tests/unit/env.test.js`: AC-10 expects `trustProxyHops: 0` in the config object
- `vitest.config.js`: coverage thresholds (R12)
- `package.json` / `package-lock.json`: `npm audit fix` (R11)
- `tests/specs/00-engineering-baseline.auth.test.js`: update AC-14 (`SameSite=Strict`) and remove the "changes in spec 01" comments now that the behavior has changed on purpose
- `tests/helpers/factories.js`: `resetLoginRateLimit()` also resets the register limiter
- `CLAUDE.md`: endpoint table notes (register rate limited); env var list if one is added

## Files to create

- `src/common/middleware/fetchMetadataGuard.js`: R4

## New dependencies

No new dependencies. `npm audit fix` only updates existing transitive and direct packages
within their current semver ranges.

## Rules for implementation

- Layer rule: routes → controllers → services → Prisma. No Prisma outside services
- Validate every body/params/query with Zod via `requestValidator`
- Errors are thrown as `http-errors` and reach `errorHandler`. No stack traces or Prisma
  messages in production responses
- Ownership enforced inside the Prisma `where` (`{ id, userId }`)
- Config only via `src/config/env.js`; new variables added to `.env.example`
- Never edit an applied migration; create a new one
- No new packages unless listed above
- Each finding gets its own commit with its failing test first, so the history shows red → green per fix
- The dummy bcrypt hash is computed once at module load (not per request) and never logged
- The Fetch Metadata guard must not depend on `Origin`/`Referer` parsing; it only reads `Sec-Fetch-Site`
- Don't change response bodies beyond what's listed under Endpoints (spec 02 owns the envelope)

## Acceptance criteria

**Tokens**

- **AC-1** (R1): Given a token signed with HS256 using the public key as the secret, or an RS512 token signed with our own private key (correct `iss`/`aud`), when it's used on `/auth/me`, then 401.
- **AC-2** (R1): Given a token with `alg: none`, then 401.
- **AC-3** (R1): Given an RS256 token from our key with the wrong `iss` or wrong `aud`, or no `iss`/`aud`, then 401.
- **AC-4** (R1): Given an expired RS256 token, then 401.
- **AC-5** (R2): Given `signToken(payload, { algorithm: 'HS256' })`, then the token's header is still `RS256` and it carries `iss` and `aud`.

**Cookies & CSRF**

- **AC-6** (R3): Login sets `token` with `HttpOnly`, `SameSite=Strict`, and no `Secure` outside production.
- **AC-7** (R3): With `NODE_ENV=production`, login sets `Secure` and `SameSite=Strict`.
- **AC-8** (R3): Logout's `Set-Cookie` has the same `SameSite`/`HttpOnly` attributes and an expiry in the past.
- **AC-9** (R4): `POST /links`, `PATCH /links/:id`, `DELETE /links/:id` and `POST /auth/logout` with `Sec-Fetch-Site: cross-site` → 403 and no DB change.
- **AC-10** (R4): The same requests with `same-origin`, `same-site`, `none`, or no header behave as before.
- **AC-11** (R4): `GET` requests with `Sec-Fetch-Site: cross-site` (including the redirect) are allowed.

**URLs**

- **AC-12** (R5): `javascript:alert(1)`, `data:text/html,…`, `file:///etc/passwd`, `ftp://example.com`, `http://` (no host) → 422 on create and on update, and nothing is stored or changed.
- **AC-13** (R5): A 2049-character `https` URL → 422; a 2048-character one → 201.
- **AC-14** (R5): `http://` and `https://` URLs with paths, queries, ports, and IDN hosts → 201.

**Registration & login**

- **AC-15** (R6): Two concurrent registrations with the same email → exactly one 201 and one 409 "Email is already registered", never 500, and one user row.
- **AC-16** (R6): Sequential duplicate registration → 409 with `code: "CONFLICT"` (unchanged contract).
- **AC-17** (R7): The 21st registration from one IP within an hour → 429 `RATE_LIMITED`; no user is created by that request.
- **AC-18** (R8): Login with an unknown email performs a bcrypt comparison (spied), and returns the same status and body as a wrong password.

**Proxies**

- **AC-19** (R9): With `TRUST_PROXY_HOPS=1`, a redirect with `X-Forwarded-For: 203.0.113.7` records click IP `203.0.113.7`.
- **AC-20** (R9): With the default (0), the same header is ignored: the click IP is the socket address.
- **AC-21** (R9): With `TRUST_PROXY_HOPS=1`, the login limiter counts per forwarded IP: 20 failures from `203.0.113.7` then a request from `203.0.113.8` is not rate limited.
- **AC-22** (R9): `TRUST_PROXY_HOPS` outside 0–10 or non-integer → startup fails with a message naming it.

**Auth middleware, dependencies, coverage**

- **AC-23** (R10): `checkAuth` has no role logic; `req.user` is exactly `{ userId }` (unit test with a stub request).
- **AC-24** (R11): `npm audit --omit=dev` lists no `zod`, `body-parser` or `ip-address` findings.
- **AC-25** (R12): `vitest.config.js` declares the thresholds; `npm run test:coverage` passes at or above them.
- **AC-26**: All spec 00 characterization tests still pass, except two deliberate updates: AC-14's `SameSite` assertion (now `Strict`) and `env.test.js` AC-10 (config gains `trustProxyHops: 0`).
- **AC-27** (R1): Given an RS256 token from our key with correct `iss`/`aud` but **no `exp`**, then 401.

## Tests to write

File(s): `tests/specs/01-security-hardening.{tokens,csrf,production,links,auth,proxy,proxy-default}.test.js`
(each env scenario in its own file, because `env.js` is validated once per module graph),
`tests/helpers/tokens.js` (forged-token and signed-cookie builders),
`tests/unit/{jwt-utils,check-auth}.test.js`

### Unit tests

| Function      | Input                                         | Expected                        | AC    |
| ------------- | --------------------------------------------- | ------------------------------- | ----- |
| `verifyToken` | HS256 token signed with the public key        | rejects                         | AC-1  |
| `verifyToken` | `alg: none` token                             | rejects                         | AC-2  |
| `verifyToken` | RS256, wrong/missing `iss` or `aud`           | rejects                         | AC-3  |
| `verifyToken` | RS256, `exp` in the past                      | rejects                         | AC-4  |
| `signToken`   | `{ algorithm: 'HS256' }` override             | header `RS256`, has `iss`/`aud` | AC-5  |
| `checkAuth()` | stub req with a valid cookie                  | `req.user` equals `{ userId }`  | AC-23 |
| `parseEnv`    | `TRUST_PROXY_HOPS` = `-1`, `11`, `1.5`, `abc` | issue names `TRUST_PROXY_HOPS`  | AC-22 |

Malicious tokens are built with `jsonwebtoken` directly in the test (that's the point: the
attacker controls the header).

### Endpoint tests

| Endpoint                          | Cases                                                                                             | AC          |
| --------------------------------- | ------------------------------------------------------------------------------------------------- | ----------- |
| `GET /auth/me`                    | forged tokens via `Cookie` (signed with the test `COOKIE_SECRET`) → 401                           | AC-1–4      |
| `POST /auth/login`                | cookie attributes; production attributes via `vi.stubEnv('NODE_ENV','production')` + fresh import | AC-6, AC-7  |
| `POST /auth/logout`               | cookie attributes                                                                                 | AC-8        |
| state-changing routes             | `Sec-Fetch-Site` matrix; DB unchanged on 403                                                      | AC-9, AC-10 |
| `GET` routes + redirect           | `cross-site` allowed                                                                              | AC-11       |
| `POST /links`, `PATCH /links/:id` | bad schemes, length boundary, good URLs; DB state                                                 | AC-12–14    |
| `POST /auth/register`             | `Promise.all` race; sequential duplicate; 21st request → 429                                      | AC-15–17    |
| `POST /auth/login`                | `vi.spyOn(bcrypt, 'compare')` on unknown email; identical bodies                                  | AC-18       |
| redirect + login with proxies     | `vi.stubEnv('TRUST_PROXY_HOPS', …)` + `vi.resetModules()` + dynamic `import('src/app.js')`        | AC-19–21    |

Tests that need a different env (production cookies, proxy hops) import the app _after_
`vi.stubEnv` + `vi.resetModules()`, because `env.js` is validated and frozen at import.

## Security & privacy

- This spec _is_ the security work; each rule above maps to a finding.
- Existing sessions are invalidated by the new `iss`/`aud` claims. Announce "you'll need to log in again".
- Misconfiguring `TRUST_PROXY_HOPS` too high lets clients spoof IPs; the default (0) is safe, and
  the README explains how to choose the value.
- The dummy hash contains no secret; it's a hash of a random value generated at startup.
- `Sec-Fetch-Site` can be forged by non-browser clients, but those don't carry a victim's
  cookies, so CSRF doesn't apply to them. The guard only needs to stop browsers.

## Rollout

- New optional env var `TRUST_PROXY_HOPS` (default 0). Set it in production to the number of
  proxies in front of the app (decided in spec 09).
- Breaking: all existing tokens become invalid (new claims) → users log in again.
- Breaking for any cross-site browser client: the cookie is no longer sent cross-site. There is
  no such client today (Open question 1).
- No migrations. Rollback: revert the PR (old tokens won't come back, users log in once more).

## Definition of done

- [ ] Each of F01, F02, F03, F06, F07, F08, F12, F26 has a commit whose test failed before the fix
- [ ] All 27 acceptance criteria have passing tests (AC-24, AC-25 verified by command)
- [ ] `npm run check` passes and `npm run test:coverage` meets the thresholds
- [ ] `npm audit --omit=dev` shows only Prisma-7-dependent findings
- [ ] `curl -X POST -H "Sec-Fetch-Site: cross-site" …/api/v1/auth/logout` → 403
- [ ] CLAUDE.md endpoint table and `.claude/specs/README.md` updated

## Open questions

All resolved 2026-12-01:

- [x] **Frontend location.** Assume the frontend will be same-site (or there is none yet), so
      `SameSite=Strict` stands. If a cross-site frontend is chosen later, revisit F02 in a new
      spec: `SameSite=None` + CSRF tokens + CORS.
- [x] **Forced re-login.** Accepted. Adding `iss`/`aud` logs everyone out once on deploy.
- [x] **Registration limit.** 20 per hour per IP, to be friendlier to shared networks (offices,
      universities) while still slowing down bulk account creation.
