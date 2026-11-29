---
description: Seed realistic dummy users, links, or clicks into the TinyLink dev database
argument-hint: '<entity> <count> [key=value…]  e.g. users 5 | links 20 email=a@b.com | clicks 500 shortCode=abc1234 days=30'
allowed-tools: Read, Grep, Glob, Write, Bash(node:*)
---

User input: $ARGUMENTS

## Step 1: Learn the shape

Read `prisma/schema.prisma` (User, Link, Click), `src/config/database.js`, `src/config/env.js`,
`src/modules/auth/auth-service.js` (password hashing) and `src/common/utils/short-code.js`.

## Step 2: Parse arguments

`<entity> <count>` plus optional `key=value` extras:

| Entity   | Extras                                                                       |
| -------- | ---------------------------------------------------------------------------- |
| `users`  | none                                                                         |
| `links`  | `email=<owner>` (required); `expired=<n>`, `inactive=<n>` (how many of them) |
| `clicks` | `shortCode=<code>` or `linkId=<uuid>` (required); `days=<n>` (default 30)    |

If they're invalid, print the usage line from `argument-hint` and stop.

## Step 3: Safety guard

Refuse and ask the user if `NODE_ENV=production`, or if `DATABASE_URL` doesn't point at
`localhost`/`127.0.0.1`/a docker-compose service, or if it points at the `_test` database (tests
truncate it anyway).

## Step 4: Verify parents

The owner email (links) or the link (clicks) must exist. If not: "No user/link found for <value>."

## Step 5: Write and run a temporary script

Write `.claude/tmp/seed-<entity>.mjs` (git-ignored; it has to live inside the repo so
`@prisma/client` resolves). The script:

- imports the project's own Prisma client from `src/config/database.js`. Never hardcodes credentials
- generates realistic values with no new packages (no faker unless it's already installed):
  - **users**: varied names, unique emails `first.last<NN>@example.com` (reserved test domain),
    password `password123` hashed with bcrypt cost 12, as the app does
  - **links**: real-looking `https://` URLs across common sites and paths; codes from
    `generateShortCode()`; a mix of no-expiry, future-expiry, and the requested expired/inactive ones
  - **clicks**: timestamps spread over `days` with a daytime/weekday bias; realistic user agents
    (desktop/mobile mix); referers like google.com, t.co, direct (null); IPs from documentation
    ranges only (`192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24`)
- checks for unique collisions (email, shortCode) before inserting
- inserts everything in ONE `prisma.$transaction` (use `createMany` where possible) and rolls back on failure
- disconnects Prisma at the end

Run it with `node .claude/tmp/seed-<entity>.mjs`, then delete the script.

## Step 6: Report

Count inserted, the ID or date range, and 5 sample rows (never password hashes). For users, remind
the user of the dev password `password123`.
