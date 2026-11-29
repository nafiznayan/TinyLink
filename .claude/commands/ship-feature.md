---
description: Commit, push, open PR, wait for CI, squash-merge, and clean up after a TinyLink feature is complete
allowed-tools: Read, Edit, Bash(git:*), Bash(gh:*), Bash(npm run check), Bash(npm test), Bash(npm run lint)
---

## Step 0: Pre-flight

- `git branch --show-current` → CURRENT_BRANCH. If it's `main`, STOP: never ship from main.
- Find the spec: `.claude/specs/<spec-name>.md`, where the branch is `feature/<spec-name>`.
- Check the spec's **Definition of done**. If any item isn't true yet, STOP and list what's missing.
- Run `npm run check` (lint + format check + full test suite). If anything fails, STOP and report it.
- Check GitHub access: is `gh` installed and authed (`gh auth status`), or is a GitHub MCP server
  connected? If neither, STOP with "Install the GitHub CLI and run `gh auth login`, or connect a
  GitHub MCP server (`/mcp`)."

## Step 1: Update the docs

- Spec header: `Status` → **Implemented**; tick the Definition of done checklist
- `.claude/specs/README.md`: roadmap status → Implemented; mark the fixed findings (Fxx) ✅
- `CLAUDE.md`: update the endpoint table (and commands, if the spec added scripts)

## Step 2: Commit message

Read `git diff --staged`, `git diff`, `git log main..HEAD --oneline` and the spec.
Conventional Commit (feat / fix / chore / docs / refactor / test / style), lowercase, no trailing
period, < 72 chars, describing what an API client or developer can now do.

Good: "feat: serve short links from the root path with reserved codes"
Bad: "feat: changed redirect-routes.js and app.js"

## Step 3: Commit

Check `git status` first. Stage only files that belong to the feature, by name. **Never** stage
`.env`, `secretKeys/`, `node_modules/`, `coverage/` or `.claude/settings.local.json`.
`git add <files>` then `git commit -m "<message>"` (with the session's attribution trailer).
Report "✓ Committed: <message>"

## Step 4: Push

`git push -u origin CURRENT_BRANCH`. Report "✓ Pushed"

## Step 5: Create the PR

`gh pr create --base main` (or the GitHub MCP). Title: plain-English feature name, no prefix.
Body:

```
## What this PR does
<spec overview>

Spec: `.claude/specs/<spec-name>.md` · Fixes: <Fxx list>

## Changes
<file: one-line description>

## Definition of done
<spec checklist, all [x]>

## How to test
1. `docker compose up -d && npm install && npm run db:migrate && npm run dev`
2. <curl steps from the spec's acceptance criteria>
3. `npx vitest run tests/specs/<spec-name>`
```

Report "✓ PR created: <url>". If creation fails, STOP. Never merge in that case.

## Step 6: Wait for CI

`gh pr checks --watch`. If any check fails, STOP: report the failing job and its log summary.
Don't merge a red PR.

## Step 7: Merge

`gh pr merge --squash --delete-branch`. Report "✓ Merged"

## Step 8: Clean up

`git checkout main`, `git pull origin main`, `git branch -D CURRENT_BRANCH` (the squash merge
makes `-d` refuse, which is expected).

## Final summary

```
/ship-feature complete
✓ Committed: <message>
✓ Pushed: <branch>
✓ CI green
✓ PR merged: <url>
✓ Branches deleted
✓ On main, up to date
Next: /create-spec <next step from .claude/specs/README.md>
```

## Rules

- Never commit to main directly. Always squash merge
- Never merge with failing CI or an unmet Definition of done
- Never force push
