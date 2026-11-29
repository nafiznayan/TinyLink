---
description: Run parallel security + quality review for a TinyLink feature. Usage /code-review-feature <spec-name>
argument-hint: '<spec-name>'
allowed-tools: Read, Grep, Glob, Bash(git diff:*), Bash(git log:*), Bash(git status:*)
---

Review pipeline for: $ARGUMENTS

- No argument: stop with "Usage: /code-review-feature <spec-name> e.g. /code-review-feature 01-security-hardening"
- If `.claude/specs/$ARGUMENTS.md` doesn't exist: report it and stop

## Pre-flight

Collect the diff for the whole feature:

- `git diff main...HEAD` (committed on this branch)
- `git diff --staged` and `git diff` (not committed yet)
- `git status --porcelain` for new untracked files. Read them, since they're not in any diff

Combine them. If everything is empty, stop with "No changes detected. Implement the feature first."

## Step 1: Parallel review

Launch BOTH in the same message so they run in parallel:

**tinylink-security-reviewer** receives: the combined diff, the spec path, the findings backlog
(`.claude/specs/README.md`), and the source dirs `src/modules/`, `src/common/`, `src/config/`,
`prisma/`. Security only.

**tinylink-quality-reviewer** receives: the same diff, spec and source dirs, plus `tests/`.
Quality, Express/Prisma conventions and maintainability only.

If either fails or returns nothing, report it. Never present a partial review as complete.

## Step 2: Unified report

De-duplicate: if both flagged the same line, merge them into one item with both perspectives.

```
Code Review Report: $ARGUMENTS

Security Findings
<tinylink-security-reviewer output>

Quality Findings
<tinylink-quality-reviewer output>

Combined Action Plan (ordered):
  1. Critical / High security
  2. Quality "Must fix" (CHANGES REQUESTED)
  3. Medium / Low security
  4. Quality suggestions

New findings for the backlog:
  Issues found that are out of scope for this spec → proposed Fxx entries + target spec

Overall Verdict:
  APPROVED: ready to ship
  APPROVED WITH SUGGESTIONS: can ship, address later
  CHANGES REQUESTED: fix before shipping (any Critical/High security OR quality CHANGES REQUESTED)
```

## Step 3: Ask

"Do you want me to implement the action plan now? (and add the new findings to the backlog?)"
Wait for explicit confirmation. Touch no files before that.
After fixes, re-run `/test-feature $ARGUMENTS` to confirm nothing broke.
