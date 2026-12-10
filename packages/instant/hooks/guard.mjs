#!/usr/bin/env node
// PreToolUse hook (Edit/Write/Bash):
//  - blocks agent writes to owner-controlled files and dependency changes,
//  - routes `git commit` / `git push` through the review gate (review.mjs).
// The owner can bypass the file guard deliberately with INSTANT_UNLOCK=1 in their own environment.

import { reviewGitCommand } from './review.mjs';

const PROTECTED = [
  'node_modules/',
  '.instant/',
  'tests/gates/',
  'instant.config.json',
  'astro.config.mjs',
  'tsconfig.json',
  'playwright.config.mjs',
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  '.npmrc',
  '.github/',
  '.githooks/',
  '.claude/',
  '.git/',
  'src/layouts/',
  'AGENTS.md',
  'AGENTS.project.md',
  'CLAUDE.md',
];

const WRITE_OPS = /(^|[\s;&|(])(rm|mv|cp|tee|truncate|touch|sed\s+-i|perl\s+-[a-z]*i|chmod|ln|git\s+(checkout|restore|rm|mv|apply|config))\b|>{1,2}/;

let input = '';
for await (const chunk of process.stdin) input += chunk;

let event;
try {
  event = JSON.parse(input);
} catch {
  process.exit(0);
}

const root = (process.env.CLAUDE_PROJECT_DIR || event.cwd || process.cwd()).replace(/\/$/, '');
const toRel = (p) => (p.startsWith(root + '/') ? p.slice(root.length + 1) : p.replace(/^\.\//, ''));
const isProtected = (rel) => PROTECTED.some((p) => (p.endsWith('/') ? rel.startsWith(p) : rel === p));

const block = (what) => {
  console.error(
    `Blocked: ${what} is owner-controlled (gates, budgets, CSP, layouts, CI, hooks, agents, dependencies).\n` +
      'Do not work around this. If a rule is in your way, stop and explain the problem to the user.'
  );
  process.exit(2);
};

const { tool_name: tool, tool_input: args = {} } = event;
const unlocked = process.env.INSTANT_UNLOCK === '1';

if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(tool)) {
  const file = args.file_path || args.notebook_path || '';
  if (!unlocked && isProtected(toRel(file))) block(toRel(file));
}

if (tool === 'Bash') {
  const cmd = args.command || '';
  if (!unlocked) {
    for (const segment of cmd.split(/&&|\|\||;|\|/)) {
      const words = segment.trim().split(/\s+/);
      const pm = words.findIndex((w) => /^(npm|pnpm|yarn|bun|npx|pnpx)$/.test(w));
      if (pm === -1) continue;
      const sub = words[pm + 1];
      const packages = words.slice(pm + 2).filter((w) => !w.startsWith('-'));
      if (/^(uninstall|remove|rm|un|update|up|upgrade|patch|patch-commit|link)$/.test(sub)) block('changing dependencies');
      if (/^(install|i|add)$/.test(sub) && packages.length) block('adding dependencies');
      if (/^(npm|yarn|bun)$/.test(words[pm]) && /^(install|i|ci|add|run)$/.test(sub)) {
        console.error('This repo uses pnpm. Use pnpm install / pnpm <script>.');
        process.exit(2);
      }
    }
    if (/core\.hooksPath|--no-verify/.test(cmd)) block('git hook configuration');
    if (WRITE_OPS.test(cmd)) {
      const hit = PROTECTED.find((p) => cmd.includes(p === '.git/' ? p : p.replace(/\/$/, '')));
      if (hit) block(hit);
    }
  }
  // The review gate applies even when unlocked; the reviewer itself never commits.
  if (process.env.INSTANT_REVIEW_ACTIVE !== '1') reviewGitCommand(root, cmd);
}

process.exit(0);
