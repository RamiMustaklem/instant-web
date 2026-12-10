// `instant sync`: copy the harness's managed files (agent rules, agents, skills, hook settings,
// gate tests, git hook) into the project, and record them in .instant/manifest.json.
// `instant sync --check`: fail if a managed file was edited locally; warn if it is just out of date.
//
// Managed files are owned by the package version. Customize a project with AGENTS.project.md,
// your own skills/agents under other names, and instant.config.json — never by editing managed files.

import { readFile, writeFile, mkdir, readdir, chmod, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const PKG_ROOT = path.resolve(import.meta.dirname, '..');
const MANAGED = path.join(PKG_ROOT, 'managed');
const hash = (buf) => createHash('sha256').update(buf).digest('hex');

async function walk(dir, base = dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full, base)));
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out.sort();
}

export async function packageVersion() {
  return JSON.parse(await readFile(path.join(PKG_ROOT, 'package.json'), 'utf8')).version;
}

async function readManifest(root) {
  try {
    return JSON.parse(await readFile(path.join(root, '.instant/manifest.json'), 'utf8'));
  } catch {
    return { version: null, files: {} };
  }
}

const readOrNull = (f) => readFile(f).catch(() => null);

export async function sync({ root = process.cwd(), check = false, force = false } = {}) {
  const version = await packageVersion();
  const manifest = await readManifest(root);
  const files = await walk(MANAGED);

  const modified = [];
  const outdated = [];
  const missing = [];

  for (const rel of files) {
    const source = await readFile(path.join(MANAGED, rel));
    const current = await readOrNull(path.join(root, rel));
    const sourceHash = hash(source);
    if (current === null) missing.push(rel);
    else if (hash(current) !== sourceHash) {
      // Same as what we last wrote → just an older version. Different → someone edited it.
      if (manifest.files[rel] && hash(current) === manifest.files[rel]) outdated.push(rel);
      else modified.push(rel);
    }
  }

  if (check) {
    if (modified.length) {
      console.error(
        `✗ Managed harness files were edited locally (they belong to @ramimustaklem/instant@${version}):\n` +
          modified.map((f) => `  - ${f}`).join('\n') +
          '\nRevert them (pnpm instant sync --force). Put project rules in AGENTS.project.md and settings in instant.config.json.'
      );
      return 1;
    }
    if (missing.length || outdated.length || manifest.version !== version) {
      console.warn(
        `⚠ Harness files are not in sync with @ramimustaklem/instant@${version} (manifest: ${manifest.version ?? 'none'}).` +
          `${missing.length ? `\n  missing: ${missing.join(', ')}` : ''}${outdated.length ? `\n  outdated: ${outdated.join(', ')}` : ''}` +
          '\n  Run `pnpm instant sync` and commit the result.'
      );
      return process.env.CI ? 1 : 0;
    }
    console.log(`✓ Harness files match @ramimustaklem/instant@${version}.`);
    return 0;
  }

  if (modified.length && !force) {
    console.error(
      'These managed files were edited locally and would be overwritten:\n' +
        modified.map((f) => `  - ${f}`).join('\n') +
        '\nMove your changes to AGENTS.project.md / your own skill or agent, then run `pnpm instant sync --force`.'
    );
    return 1;
  }

  const record = {};
  for (const rel of files) {
    const source = await readFile(path.join(MANAGED, rel));
    const dest = path.join(root, rel);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, source);
    if ((await stat(path.join(MANAGED, rel))).mode & 0o111) await chmod(dest, 0o755);
    record[rel] = hash(source);
  }
  await mkdir(path.join(root, '.instant'), { recursive: true });
  await writeFile(
    path.join(root, '.instant/manifest.json'),
    JSON.stringify({ package: '@ramimustaklem/instant', version, files: record }, null, 2) + '\n'
  );
  const changed = [...missing, ...outdated, ...modified];
  console.log(
    `✓ Synced ${files.length} harness files from @ramimustaklem/instant@${version}` +
      (manifest.version && manifest.version !== version ? ` (was ${manifest.version})` : '') +
      (changed.length ? `\n  updated: ${changed.join(', ')}` : '\n  (no changes)')
  );
  return 0;
}
