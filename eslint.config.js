import js from '@eslint/js';
import globals from 'globals';
import prettier from 'eslint-config-prettier/flat';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig([
  globalIgnores(['coverage/', 'prisma/migrations/', 'src/generated/', '.claude/tmp/']),

  {
    files: ['**/*.js'],
    extends: [js.configs.recommended],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.node,
    },
    rules: {
      // Express error handlers must declare 4 params (err, req, res, next) even when `next` is unused.
      // `ignoreRestSiblings` allows `const { password, ...safeUser } = user` to strip fields.
      'no-unused-vars': ['error', { argsIgnorePattern: '^(_|next$)', ignoreRestSiblings: true }],
    },
  },

  // Claude Code hooks are CommonJS because the project is ESM-only.
  {
    files: ['**/*.cjs'],
    extends: [js.configs.recommended],
    languageOptions: { sourceType: 'commonjs', globals: globals.node },
  },

  // Must stay last: turns off stylistic rules that would fight Prettier.
  prettier,
]);
