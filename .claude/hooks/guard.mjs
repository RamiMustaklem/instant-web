#!/usr/bin/env node
// PreToolUse hook: blocks agent writes to owner-controlled files.
// The owner can bypass deliberately with INSTANT_UNLOCK=1 in the environment.

const PROTECTED = [
  'scripts/',
  'tests/gates/',
  'instant.config.json',
  'playwright.config.mjs',
  'package.json',
  'package-lock.json',
  '.github/',
  '.claude/settings.json',
  '.claude/hooks/',
  '.claude/skills/',
  'AGENTS.md',
  'CLAUDE.md',
];

const WRITE_OPS = /(^|[\s;&|(])(rm|mv|cp|tee|truncate|touch|sed\s+-i|perl\s+-[a-z]*i|chmod|ln|git\s+(checkout|restore|rm|mv|apply))\b|>{1,2}/;

let input = '';
for await (const chunk of process.stdin) input += chunk;

if (process.env.INSTANT_UNLOCK === '1') process.exit(0);

let event;
try {
  event = JSON.parse(input);
} catch {
  process.exit(0);
}

const root = (process.env.CLAUDE_PROJECT_DIR || event.cwd || process.cwd()).replace(/\/$/, '') + '/';
const toRel = (p) => (p.startsWith(root) ? p.slice(root.length) : p.replace(/^\.\//, ''));
const isProtected = (rel) => PROTECTED.some((p) => (p.endsWith('/') ? rel.startsWith(p) : rel === p));

const block = (what) => {
  console.error(
    `Blocked: ${what} is owner-controlled (gates, budgets, CSP, CI, hooks, dependencies).\n` +
      'Do not work around this. If a rule is in your way, stop and explain the problem to the user.'
  );
  process.exit(2);
};

const { tool_name: tool, tool_input: args = {} } = event;

if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(tool)) {
  const file = args.file_path || args.notebook_path || '';
  if (isProtected(toRel(file))) block(toRel(file));
}

if (tool === 'Bash') {
  const cmd = args.command || '';
  // Plain `npm install` / `npm ci` is fine; adding or removing packages is not.
  for (const segment of cmd.split(/&&|\|\||;|\|/)) {
    const words = segment.trim().split(/\s+/);
    const pm = words.findIndex((w) => /^(npm|pnpm|yarn|bun)$/.test(w));
    if (pm === -1) continue;
    const sub = words[pm + 1];
    const packages = words.slice(pm + 2).filter((w) => !w.startsWith('-'));
    if (/^(uninstall|remove|rm|un)$/.test(sub)) block('removing dependencies');
    if (/^(install|i|add)$/.test(sub) && packages.length) block('adding dependencies');
  }
  if (WRITE_OPS.test(cmd)) {
    const hit = PROTECTED.find((p) => cmd.includes(p.replace(/\/$/, '')));
    if (hit) block(hit);
  }
}

process.exit(0);
