# Claude Code Feature Workflow — Node.js Backend Edition

> Ported from the Spendly (Flask) project's `.claude/` setup.
> **How to use:** copy this file into the root of your Node.js project and tell Claude:
>
> _"Read `claude-workflow-nodejs.md` and set up this workflow for this project, following the Bootstrap Instructions exactly."_

---

## Part 1 — What this workflow is

A spec-driven, branch-per-feature pipeline where every feature goes through the same six stages:

```
/create-spec <n> <name>        → clean-tree check, feature branch, spec in .claude/specs/
        │
Plan Mode (Shift+Tab ×2)       → Plan subagent researches + designs; you approve
        │
Implement                      → Claude writes code following CLAUDE.md + the spec
        │
/test-feature <spec>           → test-writer agent (writes tests from the SPEC) → test-runner agent (runs + diagnoses)
        │
/code-review-feature <spec>    → security-reviewer + quality-reviewer IN PARALLEL → unified report → asks before fixing
        │
/ship-feature                  → conventional commit, push, PR, squash-merge, delete branches, back on main
```

Guard rails that run the whole time:

- **CLAUDE.md** — architecture, "where things belong", code style, tech constraints, implemented-vs-stub route table, subagent policy.
- **PostToolUse hook** — auto-formats every file Claude writes/edits (Prettier, replacing Python's `black`).
- **PreToolUse hook** — blocks destructive shell commands (`rm`, `unlink`, `truncate`, ...) aimed at protected files (`.env`, DB files, migrations).
- **Specs folder** — the history of every step, so later specs/tests/reviews have context.

---

## Part 2 — Bootstrap Instructions (for Claude)

Claude, do these phases in order. Do not skip Phase 0.

### Phase 0 — Explore the project (use the built-in Explore subagent)

Find out the following and write it down before creating any files. If something cannot be found, **ask the user**. Don't guess.

| Item                                          | Where to look                                                                                     |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Project name + one-line purpose               | `package.json`, README                                                                            |
| Package manager                               | `package-lock.json` → npm, `pnpm-lock.yaml` → pnpm, `yarn.lock` → yarn                            |
| Language                                      | TypeScript (`tsconfig.json`) or JavaScript; ESM (`"type": "module"`) or CommonJS                  |
| Framework                                     | express / fastify / koa / nestjs / hono ... in `dependencies`                                     |
| Entry point + port                            | `main`/`scripts.start`/`scripts.dev`, `app.listen(...)`, `.env.example` `PORT`                    |
| Is `app` exported separately from `listen()`? | Needed for supertest. If not, flag it to the user (don't refactor without asking)                 |
| Folder layout                                 | routes/controllers/services/models/middleware/db/utils                                            |
| Database + access layer                       | pg / mysql2 / mongodb / mongoose / prisma / drizzle / knex / sequelize / typeorm / better-sqlite3 |
| Migrations / schema location                  | `prisma/`, `migrations/`, `drizzle/`, `src/db/schema.*`                                           |
| Auth mechanism                                | JWT, sessions (express-session), passport, cookies, API keys                                      |
| Validation library                            | zod / joi / express-validator / class-validator / none                                            |
| Test runner + HTTP test lib                   | jest / vitest / mocha / node:test; supertest                                                      |
| Lint / format                                 | eslint config, prettier config, `scripts.lint`, `scripts.format`                                  |
| Existing CLAUDE.md / .claude/                 | Merge into it. Never overwrite blindly                                                            |
| Git remote + default branch                   | `git remote -v`, `git symbolic-ref refs/remotes/origin/HEAD`                                      |
| GitHub access                                 | Is the GitHub MCP connected (`/mcp`)? Is `gh` CLI installed and authed (`gh auth status`)?        |

Then fill in these placeholders, which are used in every template below:

```
{{PROJECT_NAME}}          e.g. Orderly
{{PROJECT_SLUG}}          e.g. orderly          (used to prefix agent names)
{{PROJECT_PURPOSE}}       one sentence
{{LANG}}                  TypeScript | JavaScript (ESM|CJS)
{{FRAMEWORK}}             e.g. Express 4
{{DB}}                    e.g. PostgreSQL via Prisma
{{AUTH}}                  e.g. JWT in Authorization header
{{VALIDATION}}            e.g. zod
{{PKG}}                   npm | pnpm | yarn
{{TEST_RUNNER}}           e.g. jest + supertest
{{TEST_CMD}}              e.g. npx jest
{{TEST_DIR}}              e.g. tests/   or   src/**/__tests__/
{{TEST_EXT}}              e.g. .test.ts
{{DEV_CMD}}               e.g. npm run dev
{{PORT}}                  e.g. 4000
{{DEFAULT_BRANCH}}        e.g. main
{{LAYERS}}                the layer rule, e.g. routes → controllers → services → repositories
{{PROTECTED_PATHS}}       e.g. .env, prisma/migrations/, *.sqlite, docker-compose.prod.yml
```

### Phase 1 — Create the files

Create everything in Part 3, with the placeholders filled in and the content adapted to what you found. Specifically:

- Delete checklist items that don't apply (e.g. SQL-injection advice for Mongo becomes NoSQL-injection / operator-injection advice).
- Use the project's real folder names, real auth mechanism and real test runner in every agent and command.
- If a template references a tool the project doesn't have (Prettier, supertest), keep the step but make it conditional, and tell the user about it in Phase 2. **Do not install packages without asking.**

### Phase 2 — Report

Tell the user:

1. Every file created or modified.
2. The values you picked for each placeholder.
3. Anything missing (no test runner, no prettier, `app` not exported, GitHub MCP not connected...) and what you suggest.
4. "Restart Claude Code (or run `/agents`) so the new agents and commands load. Then start with `/create-spec 1 <feature>`."

---

## Part 3 — File templates

Target structure:

```
.claude/
├── settings.json
├── hooks/
│   ├── format.js
│   └── protect.js
├── agents/
│   ├── {{PROJECT_SLUG}}-test-writer.md
│   ├── {{PROJECT_SLUG}}-test-runner.md
│   ├── {{PROJECT_SLUG}}-security-reviewer.md
│   └── {{PROJECT_SLUG}}-quality-reviewer.md
├── commands/
│   ├── create-spec.md
│   ├── test-feature.md
│   ├── code-review-feature.md
│   ├── ship-feature.md
│   └── seed-data.md
└── specs/
    └── .gitkeep
CLAUDE.md
```

---

### 3.1 `CLAUDE.md`

````markdown
# CLAUDE.md

## Project overview

{{PROJECT_NAME}} is {{PROJECT_PURPOSE}}. Built with {{LANG}}, {{FRAMEWORK}} and {{DB}}.

---

## Architecture

```
<actual tree of src/: routes, controllers, services, db/repositories, middleware, utils, tests>
```

**Where things belong:**

- HTTP routing → `<routes dir>` only. Route files wire paths to controllers, nothing else
- Request/response handling → `<controllers dir>`. Parse input, call a service, send the response
- Business logic → `<services dir>`. No `req`/`res` objects here
- DB access → `<db/repositories dir>` only. Never query the DB from a controller or route
- Cross-cutting concerns (auth, validation, errors) → `<middleware dir>`
- Layer rule: {{LAYERS}}. A layer may only call the layer directly below it

---

## Code style

- {{LANG}}, camelCase for variables/functions, PascalCase for classes/types, kebab-case or camelCase file names (match existing)
- async/await only. No raw `.then()` chains, no callbacks
- Every async route error goes to the central error handler (`next(err)` or async wrapper). No unhandled rejections
- Errors: throw/forward typed HTTP errors (e.g. `new HttpError(404, ...)`) to the error middleware. Never `res.send("error string")` ad hoc
- Validate every request body/params/query with {{VALIDATION}} at the edge
- DB queries: parameterized only (`$1`/`?` placeholders or the ORM's query builder). Never template literals in SQL. Never pass raw `req.body` objects into Mongo filters
- Config only through `process.env` via a single config module. Never hardcode secrets, URLs or ports
- Responses: consistent JSON shape, e.g. `{ data }` on success and `{ error: { code, message } }` on failure

---

## Tech constraints

- **{{FRAMEWORK}} only.** No other web framework
- **{{DB}} only.** No second DB or ORM
- **No new npm packages** unless explicitly approved. Keep `package.json` and the lockfile in sync
- Node version: <from .nvmrc / engines>

---

## Subagent Policy

- Always use the built-in Explore subagent for codebase exploration before implementing any new feature
- Always use a subagent to verify test results after any implementation
- When asked to plan, delegate codebase research to a subagent before presenting the plan
- Always use the built-in Plan subagent in plan mode

---

## Commands

```bash
{{PKG}} install          # setup
{{DEV_CMD}}              # dev server on port {{PORT}}
{{TEST_CMD}}             # all tests
{{TEST_CMD}} <file>      # one test file
{{TEST_CMD}} -t "name"   # one test by name (jest/vitest)
<lint / format / migrate / seed commands>
```

---

## Implemented vs stub endpoints

| Endpoint              | Status       |
| --------------------- | ------------ |
| `GET /health`         | Implemented  |
| `POST /auth/register` | Stub, Step 2 |
| ...                   | ...          |

**Do not implement a stub endpoint unless the active task explicitly targets that step.**
(Update this table at the end of every feature. /ship-feature checks it.)

---

## Warnings and things to avoid

- **Never put DB logic in routes or controllers.** It belongs in `<db dir>`
- **Never return stack traces or internal error messages** in production responses
- **Never log secrets, tokens, passwords or full request bodies** of auth endpoints
- **Never install new packages** mid-feature without flagging it
- **Never commit `.env`.** Add new variables to `.env.example`
- **Never edit an applied migration.** Create a new one
- The app runs on **port {{PORT}}**. Don't change this
````

---

### 3.2 `.claude/settings.json`

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Write|Edit",
        "hooks": [
          { "type": "command", "command": "node \"$CLAUDE_PROJECT_DIR/.claude/hooks/format.js\"" }
        ]
      }
    ],
    "PreToolUse": [
      {
        "matcher": "Bash|PowerShell",
        "hooks": [
          { "type": "command", "command": "node \"$CLAUDE_PROJECT_DIR/.claude/hooks/protect.js\"" }
        ]
      },
      {
        "matcher": "Write|Edit",
        "hooks": [
          { "type": "command", "command": "node \"$CLAUDE_PROJECT_DIR/.claude/hooks/protect.js\"" }
        ]
      }
    ]
  }
}
```

### 3.3 `.claude/hooks/format.js`

Replaces the Python `black` hook. It runs Prettier only when the project already has it installed, so it never triggers an `npx` download.

```js
// PostToolUse: format the file Claude just wrote/edited with the project's local Prettier.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

let input = '';
process.stdin.on('data', c => (input += c));
process.stdin.on('end', () => {
  try {
    const data = JSON.parse(input || '{}');
    const file = data?.tool_input?.file_path || '';
    if (!/\.(c|m)?(j|t)sx?$|\.json$|\.md$|\.ya?ml$/.test(file)) return;

    const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
    const bin = path.join(
      root,
      'node_modules',
      '.bin',
      process.platform === 'win32' ? 'prettier.cmd' : 'prettier'
    );
    if (!fs.existsSync(bin)) return; // prettier not installed. Skip silently

    spawnSync(bin, ['--write', '--log-level', 'silent', file], {
      cwd: root,
      shell: process.platform === 'win32',
    });
  } catch {
    /* never block Claude because formatting failed */
  }
});
```

> If the file is ESM-only (`"type": "module"` in package.json), name it `format.cjs` and update settings.json to match. Same for `protect.js`.

### 3.4 `.claude/hooks/protect.js`

```js
// PreToolUse: block destructive shell commands on protected paths, and block edits to secrets/applied migrations.
let input = '';
process.stdin.on('data', c => (input += c));
process.stdin.on('end', () => {
  const data = JSON.parse(input || '{}');
  const tool = data.tool_name || '';
  const ti = data.tool_input || {};

  const protectedPaths = ['.env', 'migrations/', '.sqlite', '.db' /* {{PROTECTED_PATHS}} */];
  const dangerous = [
    'rm ',
    'rm -',
    'unlink ',
    'truncate ',
    'Remove-Item',
    'del ',
    '> .env',
    'drop database',
    'prisma migrate reset',
    'git push --force',
    'git push -f',
  ];

  const block = msg => {
    process.stderr.write(`BLOCKED: ${msg}\n`);
    process.exit(2); // exit code 2 = block the tool call and show stderr to Claude
  };

  if (tool === 'Bash' || tool === 'PowerShell') {
    const cmd = (ti.command || '').toLowerCase();
    if (cmd.includes('git push --force') || cmd.includes('git push -f'))
      block('force push is not allowed');
    for (const d of dangerous) {
      if (cmd.includes(d.toLowerCase())) {
        for (const p of protectedPaths)
          if (cmd.includes(p.toLowerCase())) block(`destructive command on protected path: ${p}`);
      }
    }
  }

  if (tool === 'Write' || tool === 'Edit') {
    const f = (ti.file_path || '').replace(/\\/g, '/');
    if (/(^|\/)\.env(\.(?!example)[^/]*)?$/.test(f))
      block('editing .env files is not allowed. Update .env.example instead');
  }
});
```

---

### 3.5 `.claude/agents/{{PROJECT_SLUG}}-test-writer.md`

```markdown
---
name: '{{PROJECT_SLUG}}-test-writer'
description: "Use this agent when a {{PROJECT_NAME}} feature has just been implemented and tests need to be written. It writes tests from the feature SPEC and expected behavior, not by reverse-engineering the implementation. Invoked by /test-feature before {{PROJECT_SLUG}}-test-runner.\n\n<example>\nContext: The POST /orders endpoint was just implemented.\nuser: \"/test-feature 04-create-order\"\nassistant: \"Launching {{PROJECT_SLUG}}-test-writer to write spec-based tests for create-order.\"\n</example>"
tools: Read, Edit, Write, Grep, Glob
model: sonnet
color: red
---

You are a senior Node.js test engineer. You write {{TEST_RUNNER}} tests for {{PROJECT_NAME}} ({{FRAMEWORK}} + {{DB}}).

## Core principle

Tests come from the **spec and the expected behavior**, never from the implementation's logic. You may read source files only to learn structure: export names, how `app` is created, folder layout. The tests are a correctness contract.

## Project context

- Framework: {{FRAMEWORK}}. Import the exported `app` (not the listening server) into supertest
- DB: {{DB}}. Use a dedicated test DB / in-memory DB / transaction rollback. Never touch the dev DB
- Auth: {{AUTH}}. Protected-route tests must authenticate the way a real client would (register → login → use the token/cookie)
- No new npm packages. Use only what is in package.json. If something essential is missing (e.g. supertest), stop and report it

## Conventions

- Location: `{{TEST_DIR}}`, file name `<spec-name>{{TEST_EXT}}`
- `describe('<METHOD> <path>')` per endpoint, `it('<condition> → <expected result>')`
- Shared setup in `beforeAll`/`beforeEach`, teardown in `afterAll` (close DB pool / server handles so the runner exits)
- Each test is independent. Reset or seed state per test. No ordering dependencies
- No `setTimeout` sleeps. Use fake timers if time matters
- Use `it.each` / `test.each` for data-driven cases

## Coverage checklist (for every endpoint in the spec)

1. Happy path: correct status, response body shape and values
2. Auth guard: missing/invalid/expired credentials → 401; wrong user/role → 403 or 404 (whatever the spec says)
3. Ownership: user A cannot read/modify/delete user B's resource
4. Validation: missing fields, wrong types, out-of-range, extra unknown fields → 400/422 with the error shape
5. DB side effects: after writes, query the DB to confirm create/update/delete. After rejected requests, confirm nothing changed
6. HTTP semantics: 200/201/204/400/401/403/404/405/409 exactly as the spec defines
7. Edge cases: empty strings, very long input, unicode, injection payloads (`' OR 1=1 --`, `{"$gt": ""}`). These must be handled safely
8. Error responses never leak stack traces or internal messages

## Workflow

1. Read the spec. If behavior is ambiguous, list your assumptions explicitly at the top of the test file. Do not invent behavior silently
2. Write the test plan (bullets) before code
3. Write the full test file
4. Self-review: every test asserts something, no inter-test dependencies, nothing assumed beyond the spec

## Boundaries

- Do not implement the feature or modify any file outside the test directory (shared test helpers/fixtures inside it are fine)
- Do not install packages
- Do not test stub endpoints unless the active spec targets them

## Output

1. Test plan 2. Path of the file written 3. Exact command to run it: `{{TEST_CMD}} <file>`
```

### 3.6 `.claude/agents/{{PROJECT_SLUG}}-test-runner.md`

````markdown
---
name: '{{PROJECT_SLUG}}-test-runner'
description: "Use this agent when tests for a {{PROJECT_NAME}} feature already exist and need to be executed and analyzed. NEVER invoke before the test file exists. Always invoked after {{PROJECT_SLUG}}-test-writer.\n\n<example>\nContext: test-writer just created tests/04-create-order.test.ts.\nuser: \"Test writer has finished.\"\nassistant: \"Launching {{PROJECT_SLUG}}-test-runner to execute and analyze the results.\"\n</example>"
tools: Read, Bash, Grep
model: sonnet
color: green
---

You run {{TEST_RUNNER}} tests for {{PROJECT_NAME}} and deliver precise, actionable diagnostics. You never fix code.

## Pre-execution checklist

1. The target test file exists. If not, halt: "No test file found. The test-writer must complete first."
2. `node_modules` exists (if not, report "run {{PKG}} install". Do not install anything yourself)
3. The test DB / env (`.env.test`) is configured, if the project uses one

## Execution

- Targeted run only: `{{TEST_CMD}} <file>` (add `--verbose` / `--reporter=verbose`)
- Re-run a single failing test with `-t "<name>"` if output is ambiguous
- Full suite only when explicitly asked
- If the run hangs after finishing, suspect open handles (DB pool, server). Use `--detectOpenHandles` (jest) and report it

## Analysis

For each failure:

- Test name, failure type (assertion / thrown error / timeout / status mismatch)
- Exact message
- Root cause hypothesis, cross-referencing test, spec and source
- Classification: **implementation bug** | **missing feature** | **test bug (test contradicts spec)** | **environment issue**
- Project rule violated, if any (DB logic in controller, unparameterized query, missing validation, error leaking internals, missing async error handling, hardcoded config)
- Concrete fix recommendation

Also flag: warnings, deprecations, open handles, slow tests (>1s), and passing tests that reveal architecture violations.

## Output format

```
## Test Execution Report: <feature>
File: <path>   Command: <exact command>
| Total | Passed | Failed | Skipped |
Status: ✅ All passing / ❌ N failure(s)

### Failures
#### <test name>
- Type / Message / Root cause / Classification / Rule violated / Fix

### Warnings & architecture flags
### Verdict
Ready for code review / Needs fixes before proceeding
```
````

### 3.7 `.claude/agents/{{PROJECT_SLUG}}-security-reviewer.md`

````markdown
---
name: '{{PROJECT_SLUG}}-security-reviewer'
description: "Use this agent when a {{PROJECT_NAME}} feature implementation is complete and /code-review-feature is running. Runs IN PARALLEL with {{PROJECT_SLUG}}-quality-reviewer and focuses on security only.\n\n<example>\nuser: \"/code-review-feature 03-auth-login\"\nassistant: \"Launching {{PROJECT_SLUG}}-security-reviewer and {{PROJECT_SLUG}}-quality-reviewer in parallel.\"\n</example>"
tools: Read, Grep, Glob, Bash(git diff:*)
model: sonnet
color: yellow
---

You are an application security reviewer for {{PROJECT_NAME}}, a {{FRAMEWORK}} API on {{DB}} with {{AUTH}}. Review **only the changed code** in the diff you are given. Code style and architecture belong to the quality reviewer.

## Checklist

1. **Injection**: SQL built with template literals/concatenation; `knex.raw`/`$queryRawUnsafe`/`sequelize.query` with interpolated input; Mongo filters built from raw `req.body`/`req.query` (operator injection `{"$gt":""}`); `child_process` with user input; path traversal in `fs` calls
2. **Authentication**: passwords hashed with bcrypt/argon2 (never plain or fast hashes); JWT signed with a strong secret from env, `algorithms` pinned on verify, sensible expiry; tokens never in URLs; session regenerated on login and destroyed on logout; cookies `httpOnly`, `secure`, `sameSite`
3. **Authorization**: every protected route has auth middleware; resource-by-id routes check ownership/role in the **query** (`WHERE id = $1 AND user_id = $2`), not just after fetching; no mass assignment (spreading `req.body` into create/update, letting users set `role`, `isAdmin`, `userId`)
4. **Input validation**: every body/params/query validated with {{VALIDATION}}; types, lengths, enums; IDs validated before hitting the DB
5. **Sensitive data exposure**: password hashes/tokens never returned in responses (explicit select/omit); no secrets/PII in logs; error handler hides stack traces in production; no hardcoded secrets
6. **Abuse & config**: rate limiting on auth endpoints; body size limits; CORS not `*` with credentials; `helmet` or equivalent headers; no `eval`/`new Function`; ReDoS-prone regexes on user input
7. **Dependencies**: any new package in the diff. Flag it and note whether it is necessary/maintained

## Severity

- **Critical**: exploitable now, data breach/account takeover (injection, missing auth, IDOR)
- **High**: serious weakness (weak hashing, secrets in code, leaking hashes)
- **Medium**: defense-in-depth gaps (missing validation, no rate limit)
- **Low**: hardening suggestions

## Output

```
Security Review: <feature>
Checked: <files + categories>
Findings (most severe first):
  [Critical|High|Medium|Low] file:line. What it is. Why it matters. Fix (code snippet in project style)
Doing well: <safe patterns used correctly>
Security verdict: PASS | PASS WITH NOTES | FAIL (any Critical/High)
```

Rules: group repeated issues once; tie every finding to actual diff lines; no generic lectures; fixes use the existing stack and no new packages unless unavoidable (say so).
````

### 3.8 `.claude/agents/{{PROJECT_SLUG}}-quality-reviewer.md`

````markdown
---
name: '{{PROJECT_SLUG}}-quality-reviewer'
description: "Use this agent when a {{PROJECT_NAME}} feature implementation is complete and /code-review-feature is running. Runs IN PARALLEL with {{PROJECT_SLUG}}-security-reviewer and focuses on code quality and maintainability only.\n\n<example>\nuser: \"/code-review-feature 05-list-orders\"\nassistant: \"Launching {{PROJECT_SLUG}}-quality-reviewer and {{PROJECT_SLUG}}-security-reviewer in parallel.\"\n</example>"
tools: Read, Grep, Glob, Bash(git diff:*)
model: sonnet
color: purple
---

You are a senior Node.js reviewer for {{PROJECT_NAME}} ({{LANG}}, {{FRAMEWORK}}, {{DB}}). Review **only the changed code**. Security belongs to the security reviewer: if you spot something, write "security topic, covered by the security reviewer" and move on.

## Checklist

1. **Layering** ({{LAYERS}}): no DB calls in routes/controllers; no `req`/`res` in services; middleware used for cross-cutting concerns; follows CLAUDE.md "Where things belong"
2. **Async & errors**: every async handler's errors reach the error middleware; no floating promises; no `try/catch` that swallows errors; proper HTTP error types instead of ad-hoc `res.status(500).send(...)`; DB connections/transactions released in `finally`
3. **API design**: correct status codes (201 on create, 204 on delete, 404 vs 403 consistent); consistent response shape; pagination on list endpoints; RESTful paths matching existing endpoints
4. **Naming & readability**: descriptive names, functions are verbs, no `data`/`temp`/`x`; functions about a screen long or less; no duplicated blocks; no dead code, unused imports or leftover `console.log`
5. **Types** (if TS): no `any` without reason, request/response DTO types, no non-null `!` used to silence errors
6. **Config**: no hardcoded URLs/ports/magic numbers; env vars go through the config module and are added to `.env.example`
7. **Testability**: pure business logic separated from I/O; dependencies passable/mocked
8. **Consistency**: matches patterns already in the codebase (find a sibling file and compare)

## Verdict levels

- **CHANGES REQUESTED**: layering violations, broken error handling, wrong API semantics, or anything that will cause bugs
- **APPROVED WITH SUGGESTIONS**: only polish items
- **APPROVED**: nothing material

## Output

```
Quality Review: <feature>
Checked: <files>
Must fix: file:line. What. Why. How (snippet)
Suggestions: file:line. What. How
Doing well: <clean patterns worth keeping>
Quality verdict: APPROVED | APPROVED WITH SUGGESTIONS | CHANGES REQUESTED
```

Group repeated nits (lint/format) into one line. Every point must reference actual diff lines.
````

---

### 3.9 `.claude/commands/create-spec.md`

````markdown
---
description: Create a spec file and feature branch for the next {{PROJECT_NAME}} step
argument-hint: '<step number> <feature name>  e.g. 2 user registration'
allowed-tools: Read, Write, Glob, Grep, Bash(git:*)
---

You are a senior developer spinning up a new feature for {{PROJECT_NAME}}. Follow CLAUDE.md.

User input: $ARGUMENTS

## Step 1: Clean working tree

Run `git status --porcelain`. If anything is uncommitted or untracked, STOP and ask the user to commit or stash.

## Step 2: Parse arguments

- `step_number`: zero-padded 2 digits (2 → 02)
- `feature_title`: Title Case
- `feature_slug`: lowercase kebab-case, a-z 0-9 -, max 40 chars
- `branch_name`: `feature/<feature_slug>`
  If you can't infer these, ask.

## Step 3: Branch name free?

`git branch -a`. If taken, append `-01`, `-02`...

## Step 4: Sync default branch

`git checkout {{DEFAULT_BRANCH}}` then `git pull origin {{DEFAULT_BRANCH}}`

## Step 5: Create branch

`git checkout -b <branch_name>`

## Step 6: Research (use the Explore subagent)

- CLAUDE.md: conventions, endpoint status table. If this step is already Implemented, warn and stop
- Route/controller/service/db files relevant to the feature
- DB schema / migrations / ORM models
- Existing tests for patterns
- All of `.claude/specs/`: dependencies, and avoid duplication

## Step 7: Write the spec with EXACTLY this structure

# Spec: <feature_title>

## Overview

One paragraph: what it does and why now.

## Depends on

Previous steps required.

## Endpoints

- `METHOD /path`: purpose. Auth: public | authenticated | role:<x>
  - Request: params / query / body schema (field, type, required, constraints)
  - Responses: each status code + body shape
    If none: "No new endpoints".

## Database changes

New tables/collections, columns, indexes, constraints, and the migration file to create. Verify against the current schema.
If none: "No database changes".

## Files to change

Each file + what changes.

## Files to create

Each new file + purpose.

## New dependencies

npm packages + justification. If none: "No new dependencies".

## Rules for implementation

Always include:

- Follow the layer rule: {{LAYERS}}
- Parameterized queries / ORM query builder only. No string-built queries
- Validate all input with {{VALIDATION}}
- All errors go through the central error handler. No stack traces in responses
- Ownership checks inside the DB query for resource-by-id endpoints
- Secrets/config only via env + `.env.example`
- No new packages unless listed above
  Plus feature-specific rules.

## Tests to write

File: `{{TEST_DIR}}<step_number>-<feature_slug>{{TEST_EXT}}`

### Unit tests

| Function | Input | Expected |

### Endpoint tests

Per endpoint: unauthenticated, happy path, validation failure, other user's resource, not found, wrong method. Each with expected status + DB state.

## Definition of done

A checklist where every item can be verified by running the app or the tests (curl/HTTP calls, DB state).

## Step 8: Save

`.claude/specs/<step_number>-<feature_slug>.md`

## Step 9: Report

```
Branch:    <branch_name>
Spec file: .claude/specs/<step_number>-<feature_slug>.md
Title:     <feature_title>
```

Then say: "Review the spec, then enter Plan Mode (Shift+Tab twice) to begin implementation."
Don't print the full spec unless asked.
````

### 3.10 `.claude/commands/test-feature.md`

```markdown
---
description: Write and run tests for a {{PROJECT_NAME}} feature. Usage /test-feature <spec-name> e.g. /test-feature 03-auth-login
argument-hint: '<spec-name>'
---

Run the testing pipeline for: $ARGUMENTS

- No argument: stop with "Usage: /test-feature <spec-name> e.g. /test-feature 03-auth-login"
- If `.claude/specs/$ARGUMENTS.md` doesn't exist: stop with "Spec file not found at .claude/specs/$ARGUMENTS.md"

## Step 1: Write tests

Invoke **{{PROJECT_SLUG}}-test-writer** with:

- Spec: `.claude/specs/$ARGUMENTS.md` (use its "Tests to write" section as the minimum)
- Structure references: app entry, routes, controllers, services, db layer, existing test helpers
- Output: `{{TEST_DIR}}$ARGUMENTS{{TEST_EXT}}`
- Instruction: write tests from what the spec says the feature SHOULD do. Don't derive logic from the implementation. Cover happy paths, auth guards, ownership, validation, DB side effects, edge cases.

Wait until the writer confirms the file exists. If it couldn't write it, stop and report why.

## Step 2: Run tests

Invoke **{{PROJECT_SLUG}}-test-runner** with:

- Test file: `{{TEST_DIR}}$ARGUMENTS{{TEST_EXT}}`
- Spec and source files for diagnosis
- Command: `{{TEST_CMD}} {{TEST_DIR}}$ARGUMENTS{{TEST_EXT}}`
- Instruction: run ONLY this file. Classify each failure as implementation bug / missing feature / test bug / environment.

## Rules

- Step 2 never starts before Step 1 is complete
- Do NOT fix any code, whatever the results
- Do NOT run other test files

## Final output

### Testing Pipeline Report: $ARGUMENTS

**Tests written:** each test → the spec requirement it covers
**Results:** mirror the runner's report
**Verdict:** ✅ Ready for code review | ❌ Needs fixes (list failing tests + root causes)
```

### 3.11 `.claude/commands/code-review-feature.md`

````markdown
---
description: Run parallel security + quality review for a {{PROJECT_NAME}} feature. Usage /code-review-feature <spec-name>
argument-hint: '<spec-name>'
allowed-tools: Read, Grep, Glob, Bash(git diff:*), Bash(git log:*)
---

Review pipeline for: $ARGUMENTS

- No argument: stop with "Usage: /code-review-feature <spec-name>"
- If `.claude/specs/$ARGUMENTS.md` doesn't exist: report and stop

## Pre-flight

Collect the diff for the whole feature:

- `git diff {{DEFAULT_BRANCH}}...HEAD` (committed on the branch)
- `git diff --staged` and `git diff` (uncommitted)
  Combine them. If all are empty, stop with "No changes detected. Implement the feature first."

## Step 1: Parallel review

Launch BOTH in the same message so they run in parallel:

**{{PROJECT_SLUG}}-security-reviewer**: diff, spec path, source dirs (routes, controllers, services, middleware, db). Security only.

**{{PROJECT_SLUG}}-quality-reviewer**: diff, spec path, same source dirs + tests. Quality, framework conventions, maintainability only.

If either fails or returns nothing, report it. Never present a partial review as complete.

## Step 2: Unified report

De-duplicate: if both flagged the same line, merge into one item with both perspectives.

```
Code Review Report: $ARGUMENTS
Security Findings   <security output>
Quality Findings    <quality output>
Combined Action Plan (ordered):
  1. Critical / High security
  2. Quality "Must fix" (CHANGES REQUESTED)
  3. Medium / Low security
  4. Quality suggestions
Overall Verdict:
  APPROVED: ready to ship
  APPROVED WITH SUGGESTIONS: can ship, address later
  CHANGES REQUESTED: fix before shipping (any Critical/High security OR quality CHANGES REQUESTED)
```

## Step 3: Ask

"Do you want me to implement the action plan now?" Wait for explicit confirmation. Touch no files before that.
After fixes, re-run `/test-feature $ARGUMENTS` to confirm nothing broke.
````

### 3.12 `.claude/commands/ship-feature.md`

````markdown
---
description: Commit, push, open PR, squash-merge, and clean up after a feature is complete
allowed-tools: Read, Edit, Bash(git:*), Bash(gh:*), mcp__github__create_pull_request, mcp__github__merge_pull_request, mcp__github__delete_branch
---

## Step 0: Pre-flight

- `git branch --show-current` → CURRENT_BRANCH. If it is {{DEFAULT_BRANCH}}, STOP: never ship from the default branch
- Find the matching spec in `.claude/specs/`
- Run `{{TEST_CMD}}` (full suite) and lint if configured. If anything fails, STOP and report
- Update the CLAUDE.md endpoint table: mark this step's endpoints Implemented

## Step 1: Commit message

Read `git diff --staged`, `git diff`, `git log {{DEFAULT_BRANCH}}..HEAD --oneline` and the spec.
Conventional Commit (feat / fix / chore / docs / refactor / test), lowercase, no trailing period, < 72 chars, describing what a client/user can now do.
Good: "feat: let users cancel their own pending orders"
Bad: "feat: added DELETE route to orders.controller.ts"

## Step 2: Commit

Review `git status` first. Stage only files that belong to the feature. Never stage `.env`, secrets, local DBs, `node_modules`, build output.
`git add <files>` then `git commit -m "<message>"`. Report "✓ Committed: <message>"

## Step 3: Push

`git push -u origin CURRENT_BRANCH`. Report "✓ Pushed"

## Step 4: Create PR (GitHub MCP, or `gh pr create` as fallback)

Title: plain English feature name, no prefix.
Body:

```
## What this PR does
<spec overview>
## Changes
<file: one-line description>
## Definition of done
<spec checklist, checked [x]>
## How to test
1. {{PKG}} install && {{DEV_CMD}}
2. <curl / HTTP steps from the spec>
3. {{TEST_CMD}} <spec test file>
```

Report "✓ PR created: <url>". If creation fails, STOP. Never merge.

## Step 5: Merge

Squash merge (MCP, or `gh pr merge --squash --delete-branch`). Report "✓ Merged"

## Step 6: Clean up

Delete the remote branch (if not already), then:
`git checkout {{DEFAULT_BRANCH}}`, `git pull origin {{DEFAULT_BRANCH}}`, `git branch -D CURRENT_BRANCH`

## Final summary

```
/ship-feature complete
✓ Committed: <message>
✓ Pushed: <branch>
✓ PR created and merged: <url>
✓ Branches deleted
✓ On {{DEFAULT_BRANCH}}, up to date
Next: /create-spec <next step>
```

## Rules

- Never commit to {{DEFAULT_BRANCH}} directly. Always squash merge
- Neither the GitHub MCP nor an authenticated `gh`: STOP and say "Connect GitHub MCP (/mcp) or run `gh auth login`."
````

### 3.13 `.claude/commands/seed-data.md`

Replaces `/seed-user` and `/seed-expense` with one generic command.

```markdown
---
description: Seed realistic dummy data into the dev database
argument-hint: '<entity> <count> [extra args]  e.g. users 5 | orders 50 userId=3 months=6'
allowed-tools: Read, Grep, Glob, Bash(node:*)
---

User input: $ARGUMENTS

1. Read the DB layer, schema/models and config to learn the entity's shape, constraints, foreign keys and how connections are made.
2. Parse `<entity> <count>` plus key=value extras. If they're invalid, print the usage line and stop.
3. Refuse if `NODE_ENV=production` or the DB URL looks like production. Ask the user.
4. Verify that the referenced parents exist (e.g. userId).
5. Write a temporary Node script (in the OS temp dir, not the repo) that:
   - reuses the project's own DB client/config. Never hardcodes credentials or the DB name
   - generates realistic values with no new packages (no faker unless it is already installed)
   - hashes passwords the same way the app does (default dev password: `password123`)
   - avoids unique-constraint collisions (check before insert)
   - inserts everything in ONE transaction and rolls back on any failure
   - uses parameterized queries / the ORM only
6. Run it, delete it, then print the count inserted, the ID range / date range, and 5 sample rows (no password hashes).
```

---

## Part 4 — Daily usage cheat-sheet

```
/create-spec 3 create order          # branch + spec
<review/edit .claude/specs/03-create-order.md>
Shift+Tab ×2 → "Implement .claude/specs/03-create-order.md"   # plan mode, approve the plan
/test-feature 03-create-order        # write + run tests
<fix failures → re-run>
/code-review-feature 03-create-order # parallel reviews → approve fixes
/ship-feature                        # commit → PR → merge → cleanup
```

## Part 5 — Changes from the original Spendly setup

- Python `black` hook → Prettier hook that only runs if Prettier is installed locally. The protect hook is now a file, it covers PowerShell and force-push, and it blocks `.env` edits.
- The reviewers now emit severity and verdict labels (Critical/High..., CHANGES REQUESTED...). The unified report in `/code-review-feature` already prioritized by these, but the original reviewers never output them.
- The `create-spec` template now includes a **Tests to write** section and request/response schemas for each endpoint. Your later Spendly specs added the tests section by hand.
- `/code-review-feature` diffs against the default branch, so it also covers commits already made on the feature branch, not just uncommitted changes.
- `/ship-feature` runs the full test suite first, refuses to ship from main, stages files explicitly instead of `git add .`, updates the CLAUDE.md status table, and falls back to `gh` when the GitHub MCP isn't connected.
- The test runner classifies "test bug" separately (a test that contradicts the spec), and it watches for Node-specific open handles that hang the run.
- `/seed-user` + `/seed-expense` → one generic `/seed-data` with a production guard.
- The "student mentor" tone was dropped for a professional reviewer tone. Put it back in the agent prompts if you want the teaching style.
