// `instant create <dir>`: start a new project from the starter, pinned to this harness version.

import { readFile, writeFile, mkdir, readdir, cp, rename } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { sync, packageVersion } from './sync.mjs';

const PKG_ROOT = path.resolve(import.meta.dirname, '..');
const STARTER = path.join(PKG_ROOT, 'starter');

export async function create({ dir, name, spec }) {
  if (!dir) {
    console.error('Usage: instant create <directory> [--name "Site name"] [--spec <dependency spec>]');
    return 1;
  }
  const root = path.resolve(dir);
  const empty = await readdir(root).then((e) => e.length === 0, () => true);
  if (!empty) {
    console.error(`${root} exists and is not empty.`);
    return 1;
  }

  const pkg = JSON.parse(await readFile(path.join(PKG_ROOT, 'package.json'), 'utf8'));
  const version = await packageVersion();
  const slug = path.basename(root).toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const siteName = name || path.basename(root).replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

  await mkdir(root, { recursive: true });
  await cp(STARTER, root, { recursive: true });
  await rename(path.join(root, 'gitignore'), path.join(root, '.gitignore')); // npm strips .gitignore from packages

  const sitePath = path.join(root, 'src/data/site.json');
  const site = JSON.parse(await readFile(sitePath, 'utf8'));
  site.name = siteName;
  site.description = `${siteName}: TODO one-sentence description.`;
  await writeFile(sitePath, JSON.stringify(site, null, 2) + '\n');

  // The dependency spec projects pin. Default: the npm version. For git installs before the
  // first npm release, pass --spec "github:RamiMustaklem/instant-web#instant-v<version>&path:/packages/instant".
  const harnessSpec = spec || `^${version}`;
  const projectPkg = {
    name: slug,
    version: '0.0.0',
    private: true,
    type: 'module',
    packageManager: pkg.instant?.packageManager ?? 'pnpm@12.26.0',
    engines: { node: '>=22' },
    scripts: {
      dev: 'astro dev',
      build: 'astro build',
      check: 'instant check',
      gate: 'instant gate',
      serve: 'instant serve',
      test: 'playwright test',
      verify: 'instant verify',
      'new:page': 'instant new page',
      'new:component': 'instant new component',
      instant: 'instant',
      prepare: 'git config core.hooksPath .githooks || true',
    },
    dependencies: { astro: pkg.peerDependencies.astro },
    devDependencies: {
      '@ramimustaklem/instant': harnessSpec,
      '@playwright/test': pkg.peerDependencies['@playwright/test'],
      '@axe-core/playwright': pkg.peerDependencies['@axe-core/playwright'],
    },
  };
  await writeFile(path.join(root, 'package.json'), JSON.stringify(projectPkg, null, 2) + '\n');

  const code = await sync({ root });
  if (code) return code;

  try {
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root });
  } catch {
    /* git optional */
  }

  console.log(`
Created ${siteName} in ${root} (harness @ramimustaklem/instant@${version}).

Next:
  cd ${path.relative(process.cwd(), root) || '.'}
  pnpm install
  pnpm exec playwright install chromium
  # fill in src/data/site.json (url, description), then:
  pnpm verify
  claude --agent implementer
`);
  return 0;
}
