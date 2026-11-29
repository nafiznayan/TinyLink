---
description: Create a spec file and feature branch for the next TinyLink step
argument-hint: '<step number> <feature name>  e.g. 1 security hardening'
allowed-tools: Read, Write, Glob, Grep, Bash(git:*)
---

You are a senior backend engineer spinning up the next TinyLink step. Follow CLAUDE.md.

User input: $ARGUMENTS

## Step 1: Clean working tree

Run `git status --porcelain`. If anything is uncommitted or untracked, STOP and ask the user to
commit or stash first. Do not continue until the tree is clean.

## Step 2: Parse arguments

- `step_number`: zero-padded 2 digits (1 → 01, 12 → 12)
- `feature_title`: Title Case ("Security Hardening")
- `feature_slug`: lowercase kebab-case, only a-z 0-9 -, max 40 chars ("security-hardening")
- `spec_name`: `<step_number>-<feature_slug>` ("01-security-hardening")
- `branch_name`: `feature/<spec_name>`

If the roadmap in `.claude/specs/README.md` already names this step, reuse its title and slug.
If you can't infer the values, ask.

## Step 3: Branch name free?

`git branch -a`. If taken, append `-01`, `-02`, …

## Step 4: Sync main

`git checkout main` then `git pull origin main`

## Step 5: Create the branch

`git checkout -b <branch_name>`

## Step 6: Research (use the Explore subagent)

- `CLAUDE.md`: conventions and the endpoint status table. If this step is already Implemented, warn and stop.
- `.claude/specs/README.md`: the roadmap and the **findings backlog**. Every finding (Fxx) assigned
  to this step MUST be addressed in the spec.
- All existing specs in `.claude/specs/`: dependencies; avoid duplication or contradiction.
- Relevant code: `src/modules/<module>/*-routes|controller|service|validation.js`,
  `src/common/`, `src/config/`, `prisma/schema.prisma`, `prisma/migrations/`.
- Existing tests in `tests/` for patterns and helpers.

## Step 7: Write the spec with EXACTLY this structure

```markdown
# Spec <step_number>: <feature_title>

| Field      | Value                              |
| ---------- | ---------------------------------- |
| Status     | Draft                              |
| Created    | <YYYY-MM-DD>                       |
| Fixes      | <Fxx IDs from the backlog, or "—"> |
| Depends on | <previous spec names, or "—">      |
| Branch     | <branch_name>                      |

## Overview

One paragraph: what it does, why now, and what's wrong or missing today (cite `file:line`).

## Goals

- What will be true when this is done.

## Non-goals

- What this deliberately does NOT do, and which later spec will.

## Endpoints

- `METHOD /api/v1/path`: purpose. Auth: public | authenticated
  - Request: params / query / body (field, type, required, constraints)
  - Responses: each status code with a concrete JSON example

Mark changed existing endpoints as **(changed)** and show before → after.
If none: "No endpoint changes".

## Database changes

Prisma schema diff, the migration name (`npx prisma migrate dev --name <name>`), indexes,
backfill needs. Verify against `prisma/schema.prisma`. If none: "No database changes".

## Behavior rules

Numbered, testable statements: **R1.** …, **R2.** …

## Design decisions

For each non-obvious choice: what was chosen, the alternatives, and why. This is the
"learn why" section, so explain trade-offs, not just outcomes.

## Files to change

Each file + what changes.

## Files to create

Each new file + purpose.

## New dependencies

npm packages + justification (why this one, why not built-in). If none: "No new dependencies".

## Rules for implementation

Always include:

- Layer rule: routes → controllers → services → Prisma. No Prisma outside services
- Validate every body/params/query with Zod via `requestValidator`
- Errors are thrown as `http-errors` and reach `errorHandler`. No stack traces or Prisma
  messages in production responses
- Ownership enforced inside the Prisma `where` (`{ id, userId }`)
- Config only via `src/config/env.js`; new variables added to `.env.example`
- Never edit an applied migration; create a new one
- No new packages unless listed above

Plus feature-specific rules.

## Acceptance criteria

Given / When / Then, each with an ID and the rule(s) it proves:

- **AC-1** (R1): Given …, when …, then ….

## Tests to write

File(s): `tests/specs/<spec_name>.test.js` (split into `<spec_name>.<area>.test.js` if large)

### Unit tests

| Function | Input | Expected |

### Endpoint tests

Per endpoint: unauthenticated, happy path, validation failure, other user's resource, not found,
conflicts/gone where relevant. Each with the expected status + DB state + the AC it covers.

## Security & privacy

Auth, input trust, data exposure, abuse cases for this change. "None" only if you checked.

## Rollout

Env var changes, migrations, breaking API changes, rollback plan.

## Definition of done

- [ ] Every item verifiable by running the tests or an HTTP call (curl) or checking DB state
- [ ] All acceptance criteria have passing tests
- [ ] `npm run check` passes
- [ ] CLAUDE.md endpoint table and `.claude/specs/README.md` updated

## Open questions

- [ ] Must all be resolved before Status → Approved.
```

## Step 8: Save and index

- Save to `.claude/specs/<spec_name>.md`
- In `.claude/specs/README.md`, link the spec in the roadmap table with status **Draft**

## Step 9: Report

```
Branch:    <branch_name>
Spec file: .claude/specs/<spec_name>.md
Title:     <feature_title>
Fixes:     <Fxx list>
Open questions: <count>
```

Then say: "Review the spec and answer the open questions. When it's Approved, enter Plan Mode
(Shift+Tab twice) and ask me to implement `.claude/specs/<spec_name>.md`."
Don't print the full spec unless asked.
