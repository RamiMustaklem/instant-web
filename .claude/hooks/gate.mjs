#!/usr/bin/env node
// Runs the gates from Claude Code hooks.
//   gate.mjs edit  → PostToolUse after a file edit in src/ or tests/: build + static checks (~1 s).
//   gate.mjs stop  → Stop: build + static checks + browser tests. Blocks finishing while red.
// Exit code 2 feeds the failure output back to the agent.

import { spawnSync } from 'node:child_process';

const mode = process.argv[2] === 'stop' ? 'stop' : 'edit';

let input = '';
for await (const chunk of process.stdin) input += chunk;
let event = {};
try {
  event = JSON.parse(input);
} catch {}

const root = process.env.CLAUDE_PROJECT_DIR || event.cwd || process.cwd();

if (mode === 'edit') {
  const file = event.tool_input?.file_path || '';
  if (file && !/(^|\/)(src|tests)\//.test(file)) process.exit(0);
}

const run = (cmd, args) =>
  spawnSync(cmd, args, { cwd: root, encoding: 'utf8', env: { ...process.env, CI: '' }, maxBuffer: 16 * 1024 * 1024 });
const tail = (r) => `${r.stdout || ''}${r.stderr || ''}`.trim().split('\n').slice(-40).join('\n');

const gate = run('npm', ['run', '--silent', 'gate']);
if (gate.status !== 0) {
  console.error(`npm run gate failed. Fix these before continuing:\n\n${tail(gate)}`);
  process.exit(2);
}

if (mode === 'stop') {
  const tests = run('npx', ['playwright', 'test', '--reporter=line']);
  if (tests.status !== 0) {
    const out = tail(tests);
    const missingBrowser = /Executable doesn't exist|browserType\.launch/.test(out);
    const msg = missingBrowser
      ? 'Browser tests could not run. Install a browser with `npx playwright install chromium` (or set CHROME_PATH).'
      : `Browser tests failed. Fix them before finishing:\n\n${out}`;
    // Second Stop in a row: don't loop forever, but make it explicit that the work is unverified.
    if (event.stop_hook_active) {
      console.error(`UNVERIFIED: ${msg}\nTell the user plainly that the work is not verified.`);
      process.exit(0);
    }
    console.error(msg);
    process.exit(2);
  }
}

process.exit(0);
