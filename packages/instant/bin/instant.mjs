#!/usr/bin/env node
// instant: the harness CLI.
//   instant create <dir> [--name "Site"] [--spec <dep spec>]   new project from the starter
//   instant sync [--check] [--force]                            copy managed harness files / verify them
//   instant gate                                                sync --check + astro build + check
//   instant check                                               static checks on src/ and dist/
//   instant verify                                              gate + playwright tests
//   instant serve                                               serve dist/ with production headers
//   instant new page <slug> ["Title"] [--nav] | new component <Name>
//   instant review last                                         print the stored review of HEAD
//   instant version

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { sync, packageVersion } from '../lib/sync.mjs';
import { create } from '../lib/create.mjs';

const PKG = path.resolve(import.meta.dirname, '..');
const [command, ...args] = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const bin = (name) => {
  const local = path.join(process.cwd(), 'node_modules/.bin', name);
  return existsSync(local) ? local : name;
};
const run = (cmd, argv) => spawnSync(cmd, argv, { stdio: 'inherit', cwd: process.cwd() }).status ?? 1;
const node = (script, argv = []) => run(process.execPath, [path.join(PKG, script), ...argv]);

async function main() {
  switch (command) {
    case 'create': {
      const positional = args.filter((a, i) => !a.startsWith('--') && !['--name', '--spec'].includes(args[i - 1]));
      return create({ dir: positional[0], name: option('name'), spec: option('spec') });
    }
    case 'sync':
      return sync({ check: flag('check'), force: flag('force') });
    case 'check':
      return node('lib/check.mjs');
    case 'gate': {
      const synced = await sync({ check: true });
      if (synced) return synced;
      return run(bin('astro'), ['build']) || node('lib/check.mjs');
    }
    case 'verify': {
      const synced = await sync({ check: true });
      if (synced) return synced;
      return run(bin('astro'), ['build']) || node('lib/check.mjs') || run(bin('playwright'), ['test']);
    }
    case 'serve':
      return node('lib/serve.mjs');
    case 'new':
      return node('lib/new.mjs', args);
    case 'review':
      return node('hooks/review.mjs', args);
    case 'version':
    case '--version':
    case '-v':
      console.log(await packageVersion());
      return 0;
    default:
      console.log(
        'instant <create|sync|gate|check|verify|serve|new|review|version>\n' +
          'See https://github.com/RamiMustaklem/instant-web#readme'
      );
      return command ? 1 : 0;
  }
}

process.exit(await main());
