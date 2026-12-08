// Review gate for `git commit` / `git push` (called from guard.mjs on PreToolUse/Bash).
//
// commit: staged tree must pass `pnpm gate`, then a separate read-only reviewer agent must answer
//         "VERDICT: APPROVE". The approval is stored per staged tree hash in .git/instant-review/,
//         so re-staging different content needs a new review.
// push:   every commit not yet on a remote must have an approved tree.
//
// Reviewer command: `claude -p --agent reviewer` by default. Set INSTANT_REVIEW_CMD to any shell
// command that reads the prompt on stdin and prints the review (e.g. another agent CLI).

import { spawnSync, execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const git = (root, ...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const approvalsDir = (root) => path.join(git(root, 'rev-parse', '--absolute-git-dir'), 'instant-review');
const isApproved = (root, tree) => existsSync(path.join(approvalsDir(root), `${tree}.json`));

function block(message) {
  console.error(message);
  process.exit(2);
}

export function reviewGitCommand(root, command) {
  const isCommit = /\bgit\s+(-C\s+\S+\s+)?commit\b/.test(command);
  const isPush = /\bgit\s+(-C\s+\S+\s+)?push\b/.test(command);
  if (!isCommit && !isPush) return;

  if (/--no-verify|\s-n\b|core\.hooksPath|INSTANT_(SKIP_REVIEW|UNLOCK)/.test(command)) {
    block('Blocked: commits and pushes cannot skip hooks or the review.');
  }
  if (isCommit && /\bgit\s+(add|rm|mv|stash|checkout|restore)\b/.test(command)) {
    block('Stage changes in a separate command first (git add …), then run git commit on its own so the review sees exactly what is committed.');
  }
  if (isCommit && /\scommit\b[^|;&]*\s(-[a-zA-Z]*a[a-zA-Z]*|--all)\b/.test(command)) {
    block('Do not use git commit -a. Stage with git add first, then commit, so the review sees exactly what is committed.');
  }

  if (isPush) {
    const pending = git(root, 'rev-list', 'HEAD', '--not', '--remotes').split('\n').filter(Boolean);
    const unreviewed = pending.filter((c) => !isApproved(root, git(root, 'rev-parse', `${c}^{tree}`)));
    if (unreviewed.length) {
      block(
        `Blocked: ${unreviewed.length} commit(s) were not approved by the reviewer:\n` +
          unreviewed.map((c) => `  ${git(root, 'log', '-1', '--format=%h %s', c)}`).join('\n') +
          '\nCommit through the review (git commit in Claude Code), or ask the user.'
      );
    }
    return;
  }

  // ---- commit
  const staged = git(root, 'diff', '--cached', '--name-only');
  if (!staged) return; // nothing staged: let git report it
  const tree = git(root, 'write-tree');
  if (isApproved(root, tree)) return;

  const gate = spawnSync('pnpm', ['-s', 'gate'], { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, env: { ...process.env, CI: '' } });
  const gateOut = `${gate.stdout || ''}${gate.stderr || ''}`;
  if (gate.status !== 0) {
    block(`pnpm gate failed, so the commit was not reviewed. Fix these first:\n\n${gateOut.trim().split('\n').slice(-40).join('\n')}`);
  }
  const advice = gateOut.match(/⚠ Native-first advice[\s\S]*?(?=\n\n|\n✓|$)/)?.[0] ?? 'Native-first advice: none.';
  const message = command.match(/-m\s+(["'])([\s\S]*?)\1/)?.[2] ?? command.match(/-m\s+(\S+)/)?.[1] ?? '(no -m message given)';

  const prompt = [
    'Review the STAGED changes in this repository before they are committed.',
    `Proposed commit message: ${message}`,
    `Branch: ${git(root, 'rev-parse', '--abbrev-ref', 'HEAD')}`,
    `Staged files:\n${git(root, 'diff', '--cached', '--stat')}`,
    'The deterministic gate (build, budgets, lint, CSP) already PASSED. Its native-first advice:',
    advice,
    'Inspect the diff with `git diff --cached` and read surrounding files as needed.',
    'Follow your review checklist. End with exactly one line: "VERDICT: APPROVE" or "VERDICT: CHANGES_REQUESTED".',
  ].join('\n\n');

  const env = { ...process.env, INSTANT_REVIEW_ACTIVE: '1' };
  const custom = process.env.INSTANT_REVIEW_CMD;
  const result = custom
    ? spawnSync('sh', ['-c', custom], { cwd: root, input: prompt, encoding: 'utf8', env, maxBuffer: 32 * 1024 * 1024, timeout: 840_000 })
    : spawnSync(
        'claude',
        [
          '-p',
          '--agent', 'reviewer',
          '--output-format', 'text',
          '--allowedTools', 'Read', 'Grep', 'Glob',
          'Bash(git diff:*)', 'Bash(git log:*)', 'Bash(git show:*)', 'Bash(git status:*)', 'Bash(ls:*)',
          '--disallowedTools', 'Edit', 'Write', 'MultiEdit', 'NotebookEdit', 'WebFetch', 'WebSearch',
        ],
        { cwd: root, input: prompt, encoding: 'utf8', env, maxBuffer: 32 * 1024 * 1024, timeout: 840_000 }
      );

  const review = `${result.stdout || ''}`.trim();
  if (result.error || result.status !== 0 || !review) {
    block(
      `The reviewer did not run (${result.error?.message || `exit ${result.status}`}). The commit is blocked.\n` +
        `${(result.stderr || '').trim().split('\n').slice(-10).join('\n')}\n` +
        'Make sure the `claude` CLI is installed and signed in, or set INSTANT_REVIEW_CMD. Tell the user.'
    );
  }

  const verdict = review.match(/VERDICT:\s*(APPROVE|CHANGES_REQUESTED)\s*$/m)?.[1];
  const dir = approvalsDir(root);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, `${tree}.md`), `# Review of tree ${tree}\n\nCommit message: ${message}\n\n${review}\n`);

  if (verdict === 'APPROVE') {
    writeFileSync(path.join(dir, `${tree}.json`), JSON.stringify({ tree, verdict, message, at: new Date().toISOString() }, null, 2));
    return;
  }
  block(
    verdict === 'CHANGES_REQUESTED'
      ? `The reviewer requested changes. Address every finding, re-stage, and commit again:\n\n${review}`
      : `The reviewer gave no verdict line, so the commit is blocked. Its output:\n\n${review.slice(-4000)}`
  );
}

// Lets the owner read the last review: node .claude/hooks/review.mjs last
if (process.argv[2] === 'last') {
  const root = process.cwd();
  const dir = approvalsDir(root);
  const tree = git(root, 'rev-parse', 'HEAD^{tree}');
  const file = path.join(dir, `${tree}.md`);
  console.log(existsSync(file) ? readFileSync(file, 'utf8') : `No review stored for HEAD's tree (${tree}).`);
}
