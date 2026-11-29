// PreToolUse hook: guard rails for TinyLink.
//  - Shell: block destructive commands aimed at protected paths, DB-wiping Prisma commands, force pushes.
//  - Write/Edit: block edits to real .env files, the JWT key pair, and already-applied migrations.
// Exit code 2 = block the tool call and show stderr to Claude.
const fs = require('fs');
const path = require('path');

const PROTECTED_PATHS = ['.env', 'secretkeys', 'prisma/migrations', 'migration.sql'];

// Destructive verbs, matched as whole words so "model " or "delta" don't trigger them.
const DESTRUCTIVE =
  /(^|[\s;&|(])(rm|rmdir|unlink|truncate|del|erase|shred|remove-item|ri|clear-content)(\s|$)|>\s*\S*\.env\b|\bmv\s/i;

// Always blocked, regardless of path.
const ALWAYS_BLOCKED = [
  {
    re: /\bgit\s+push\b.*(\s--force\b|\s-f\b|\s--force-with-lease\b)/i,
    why: 'force push is not allowed',
  },
  { re: /\bprisma\s+migrate\s+reset\b/i, why: '`prisma migrate reset` wipes the database' },
  {
    re: /\bprisma\s+db\s+push\b.*--(force-reset|accept-data-loss)/i,
    why: 'destructive `prisma db push`',
  },
  {
    re: /\bdrop\s+(database|schema|table)\b/i,
    why: 'DROP statements must go through a reviewed migration',
  },
  {
    re: /\bgit\s+(reset\s+--hard|clean\s+-[a-z]*f)/i,
    why: 'discards work; ask the user to run it',
  },
];

const block = msg => {
  process.stderr.write(`BLOCKED by .claude/hooks/protect.cjs: ${msg}\n`);
  process.exit(2);
};

let input = '';
process.stdin.on('data', chunk => (input += chunk));
process.stdin.on('end', () => {
  let data;
  try {
    data = JSON.parse(input || '{}');
  } catch {
    return; // malformed input: don't block
  }
  const tool = data.tool_name || '';
  const ti = data.tool_input || {};

  if (tool === 'Bash' || tool === 'PowerShell') {
    const cmd = String(ti.command || '');
    const lower = cmd.toLowerCase().replace(/\\/g, '/');

    for (const { re, why } of ALWAYS_BLOCKED) if (re.test(cmd)) block(why);

    if (DESTRUCTIVE.test(cmd)) {
      for (const p of PROTECTED_PATHS) {
        // .env.example and .env.test hold no secrets; everything else under PROTECTED_PATHS is off-limits
        const hits = lower
          .split(/\s+/)
          .some(tok => tok.includes(p) && !/\.env\.(example|test)\b/.test(tok));
        if (hits) block(`destructive command on protected path "${p}"`);
      }
    }
    return;
  }

  if (tool === 'Write' || tool === 'Edit' || tool === 'NotebookEdit') {
    const f = String(ti.file_path || '').replace(/\\/g, '/');
    const base = path.posix.basename(f);

    // .env, .env.local, .env.production... are blocked. .env.example and .env.test (throwaway values) are allowed.
    if (/^\.env(\..+)?$/.test(base) && !['.env.example', '.env.test'].includes(base)) {
      block(`editing ${base} is not allowed. Add new variables to .env.example instead`);
    }

    if (/(^|\/)secretKeys\//i.test(f)) {
      block('the JWT key pair is generated, never hand-edited (npm run keys:generate)');
    }

    // Applied migrations are immutable. Creating a NEW migration file is fine.
    if (/(^|\/)prisma\/migrations\/.+\/migration\.sql$/.test(f) && fs.existsSync(ti.file_path)) {
      block(
        'never edit an applied migration. Create a new one with `npx prisma migrate dev --name <change>`'
      );
    }
  }
});
