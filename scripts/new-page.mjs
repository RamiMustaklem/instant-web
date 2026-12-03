// Usage: npm run new:page -- <slug> ["Page title"] [--nav]
// Creates a correctly structured src/pages/<slug>.html. The gate fails until its TODOs are replaced.

import { writeFile, readFile, access } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const addToNav = args.includes('--nav');
const [slug, titleArg] = args.filter((a) => a !== '--nav');

if (!slug || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || ['index', '404'].includes(slug)) {
  console.error('Usage: npm run new:page -- <slug> ["Page title"] [--nav]\n  slug: lowercase letters, digits and dashes (not "index" or "404").');
  process.exit(1);
}

const file = path.join(ROOT, 'src/pages', `${slug}.html`);
if (await access(file).then(() => true, () => false)) {
  console.error(`src/pages/${slug}.html already exists.`);
  process.exit(1);
}

const title = titleArg || slug.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
const header = JSON.stringify({ title, description: `TODO: one-sentence description of the ${title} page.` });

await writeFile(
  file,
  `<!--page ${header}-->
<h1>${title}</h1>
<p>TODO: content.</p>
`
);
console.log(`Created src/pages/${slug}.html → /${slug}/`);

if (addToNav) {
  const navFile = path.join(ROOT, 'src/partials/header.html');
  const nav = await readFile(navFile, 'utf8');
  const link = `      <li><a href="/${slug}/" data-nav>${title}</a></li>\n`;
  await writeFile(navFile, nav.replace(/(\s*<\/ul>)/, `\n${link.trimEnd()}$1`));
  console.log(`Added /${slug}/ to the main nav.`);
}

console.log('Next: replace both TODOs (the gate fails while they remain; the description shows in search results and llms.txt).');
