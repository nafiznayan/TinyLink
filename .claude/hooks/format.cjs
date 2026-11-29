// PostToolUse hook: format the file Claude just wrote/edited with the project's local Prettier.
// Never blocks Claude. If Prettier isn't installed or formatting fails, it silently does nothing.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

let input = '';
process.stdin.on('data', chunk => (input += chunk));
process.stdin.on('end', () => {
  try {
    const data = JSON.parse(input || '{}');
    const file = data?.tool_input?.file_path || '';
    if (!/\.(c|m)?(j|t)sx?$|\.json$|\.md$|\.ya?ml$/.test(file)) return;

    const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
    const isWindows = process.platform === 'win32';
    const bin = path.join(root, 'node_modules', '.bin', isWindows ? 'prettier.cmd' : 'prettier');
    if (!fs.existsSync(bin)) return;

    // Run from the project root so .prettierrc.json and .prettierignore apply (migrations stay untouched)
    spawnSync(bin, ['--write', '--log-level', 'silent', file], { cwd: root, shell: isWindows });
  } catch {
    // never block Claude because formatting failed
  }
});
