---
description: Write and run tests for a TinyLink feature. Usage /test-feature <spec-name> e.g. /test-feature 01-security-hardening
argument-hint: '<spec-name>'
---

Run the testing pipeline for: $ARGUMENTS

- No argument: stop with "Usage: /test-feature <spec-name> e.g. /test-feature 01-security-hardening"
- If `.claude/specs/$ARGUMENTS.md` doesn't exist: stop with
  "Spec file not found at .claude/specs/$ARGUMENTS.md"
- If `vitest` isn't in `package.json`: stop with
  "Test tooling isn't installed yet. Implement 00-engineering-baseline first."
  (Exception: when $ARGUMENTS is `00-engineering-baseline` itself, the tooling is part of the
  implementation, so check it exists by now.)

## Step 1: Write tests

Invoke **tinylink-test-writer** with:

- Spec: `.claude/specs/$ARGUMENTS.md`. Its **Acceptance criteria** and **Tests to write** are the minimum
- Structure references: `src/app.js`, `src/routes/index.js`, the relevant `src/modules/*`,
  `src/common/`, `prisma/schema.prisma`, existing `tests/helpers/`
- Output: `tests/specs/$ARGUMENTS.test.js` (or `$ARGUMENTS.<area>.test.js` files)
- Instruction: write tests from what the spec says the feature SHOULD do. Don't derive logic from
  the implementation. Every AC ID must appear in a test name. Cover happy paths, auth guards,
  ownership, validation, conflicts, DB side effects, edge cases.

Wait until the writer confirms the file(s) exist. If it couldn't write them, stop and report why.

## Step 2: Run tests

Invoke **tinylink-test-runner** with:

- Test file(s): `tests/specs/$ARGUMENTS*.test.js`
- Spec and source files for diagnosis
- Command: `npx vitest run tests/specs/$ARGUMENTS --reporter=verbose`
- Instruction: run ONLY these files. Classify each failure as implementation bug / missing
  feature / test bug / environment issue.

## Rules

- Step 2 never starts before Step 1 is complete
- Do NOT fix any code, whatever the results
- Do NOT run other test files

## Final output

### Testing Pipeline Report: $ARGUMENTS

**Tests written:** a table of AC ID → test name(s). Flag any AC with no test.
**Results:** mirror the runner's report
**Verdict:** ✅ Ready for code review (`/code-review-feature $ARGUMENTS`) | ❌ Needs fixes (list
failing tests + root causes)
