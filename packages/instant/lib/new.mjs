// Generators: `instant new page …` / `instant new component …` (pnpm new:page / new:component).
//   pnpm new:page <slug> ["Title"] [--nav]   → src/pages/<slug>.astro (+ nav link)
//   pnpm new:component <Name>                → src/components/<Name>.astro (+ styleguide entry)
// Output has TODO placeholders on purpose: the gate fails until they are replaced.

import { readFile, writeFile, access, mkdir } from 'node:fs/promises';
import path from 'node:path';

const ROOT = process.cwd();
const [kind, ...rest] = process.argv.slice(2);
const flags = new Set(rest.filter((a) => a.startsWith('--')));
const [name, titleArg] = rest.filter((a) => !a.startsWith('--'));
const exists = (f) => access(f).then(() => true, () => false);
const die = (msg) => {
  console.error(msg);
  process.exit(1);
};

if (kind === 'page') {
  if (!name || !/^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)*$/.test(name) || ['index', '404', 'styleguide'].includes(name)) {
    die('Usage: pnpm new:page <slug> ["Title"] [--nav]\n  slug: lowercase, digits, dashes; nested with "/" (e.g. blog/first-post)');
  }
  const file = path.join(ROOT, 'src/pages', `${name}.astro`);
  if (await exists(file)) die(`src/pages/${name}.astro already exists.`);
  const title = titleArg || name.split('/').pop().split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
  const depth = name.split('/').length;
  const up = '../'.repeat(depth);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(
    file,
    `---
import Base from '${up}layouts/Base.astro';
---

<Base title="${title}" description="TODO: one sentence, under 160 characters, about this page.">
  <h1>${title}</h1>
  <p>TODO: content. Reuse components from src/components/ (see /styleguide/).</p>
</Base>
`
  );
  console.log(`Created src/pages/${name}.astro → /${name}/`);

  if (flags.has('--nav')) {
    const header = path.join(ROOT, 'src/components/Header.astro');
    const src = await readFile(header, 'utf8');
    const next = src.replace(/(const links = \[[^\]]*?)(\s*\];)/, (_, list, end) => `${list}, { href: '/${name}/', label: '${title}' }${end}`);
    if (next === src) die('Could not find the links array in Header.astro; add the link by hand.');
    await writeFile(header, next);
    console.log(`Added /${name}/ to the main nav.`);
  }
  console.log('Next: replace the TODOs (the gate fails while they remain).');
} else if (kind === 'component') {
  if (!name || !/^[A-Z][A-Za-z0-9]+$/.test(name)) die('Usage: pnpm new:component <PascalCaseName>');
  const file = path.join(ROOT, 'src/components', `${name}.astro`);
  if (await exists(file)) die(`src/components/${name}.astro already exists.`);
  const cls = name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
  await writeFile(
    file,
    `---
// TODO: one line on what ${name} is for.
// Native first: can this be <details>, <dialog>, popover, <form>, a link, or CSS alone?
// If it needs JS, add a <script> below (bundled, shipped only on pages that use ${name}).
interface Props {
  title: string;
}
const { title } = Astro.props;
---

<div class="${cls}">
  <h3>{title}</h3>
  <slot />
</div>

<style>
  .${cls} {
    padding: var(--space-3);
    border: 1px solid var(--border);
    border-radius: var(--radius);
  }
</style>
`
  );
  const guide = path.join(ROOT, 'src/pages/styleguide.astro');
  let g = await readFile(guide, 'utf8');
  g = g.replace(/(\n---\n)/, `\nimport ${name} from '../components/${name}.astro';$1`);
  g = g.replace(/(\n<\/Base>)/, `\n\n  <Section title="${name}">\n    <${name} title="${name} example">TODO: show each variant.</${name}>\n  </Section>$1`);
  await writeFile(guide, g);
  console.log(`Created src/components/${name}.astro and added it to /styleguide/.`);
  console.log(`Next: replace the TODOs, then add a test in tests/app/ for any behaviour.`);
} else {
  die('Usage: pnpm new:page <slug> ["Title"] [--nav]  |  pnpm new:component <Name>');
}
