// Deterministic gates. Any failure exits 1 and blocks the deploy.
// Run after `npm run build`. Browser checks (axe, keyboard, CSP at runtime) live in tests/.

import { readFile, readdir, stat } from 'node:fs/promises';
import { gzipSync, brotliCompressSync } from 'node:zlib';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');

// Budgets live in instant.config.json (owner-controlled). 14 KB ≈ the first TCP round trip.
const { budgets } = JSON.parse(await readFile(path.join(ROOT, 'instant.config.json'), 'utf8'));
export const BUDGETS = {
  htmlCompressedBytes: budgets.htmlGzipBytes,
  inlineJsBytes: budgets.inlineJsBytes,
  assetBytes: budgets.assetBytes,
};

const failures = [];
const fail = (where, msg) => failures.push(`${where}: ${msg}`);

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else out.push(full);
  }
  return out;
}
const rel = (f) => path.relative(ROOT, f);
const lineOf = (text, index) => text.slice(0, index).split('\n').length;

function scan(file, text, rules) {
  for (const [pattern, message] of rules) {
    for (const m of text.matchAll(new RegExp(pattern, 'g'))) fail(`${rel(file)}:${lineOf(text, m.index)}`, message);
  }
}

// ---------- 1. Source rules: JavaScript
const JS_RULES = [
  [/\.(innerHTML|outerHTML)\s*=/, 'HTML string sink; build nodes with createElement/textContent'],
  [/insertAdjacentHTML\s*\(/, 'HTML string sink; use insertAdjacentElement/textContent'],
  [/document\.write(ln)?\s*\(/, 'document.write is banned'],
  [/\beval\s*\(/, 'eval is banned'],
  [/new\s+Function\s*\(/, 'new Function is banned'],
  [/set(Timeout|Interval)\s*\(\s*['"`]/, 'string timers are eval'],
  [/\bimport\s*\(?\s*['"]https?:/, 'no network imports; ship local code only'],
];
for (const file of (await walk(path.join(SRC, 'js'))).filter((f) => f.endsWith('.js'))) {
  const text = await readFile(file, 'utf8');
  scan(file, text, JS_RULES);
  const clickListeners = [...text.matchAll(/addEventListener\(\s*['"]click['"]/g)].length;
  if (clickListeners > 1) fail(rel(file), `found ${clickListeners} click listeners; use the single delegated listener + actions map`);
}

// ---------- 2. Source rules: HTML
const HTML_RULES = [
  [/\son[a-z]+\s*=/i, 'inline event handler; use data-action'],
  [/\sstyle\s*=/i, 'inline style attribute; use a class (CSP blocks inline styles)'],
  [/<script\b/i, 'no <script> in pages/partials; behaviour goes in src/js/app.js'],
  [/<style\b/i, 'no <style> in pages/partials; styles go in src/styles/'],
  [/javascript:/i, 'javascript: URLs are banned'],
  [/\{\{\{/, 'raw output syntax does not exist; all {{vars}} are escaped'],
  [/<div[^>]*\sclass="[^"]*\b(btn|button)\b/i, 'use a real <button>'],
];
for (const dir of ['pages', 'partials']) {
  for (const file of (await walk(path.join(SRC, dir))).filter((f) => f.endsWith('.html'))) {
    scan(file, await readFile(file, 'utf8'), [...HTML_RULES, [/\bTODO\b/, 'unfinished TODO placeholder']]);
  }
}

// ---------- 3. Source rules: CSS uses tokens
for (const file of (await walk(path.join(SRC, 'styles'))).filter((f) => f.endsWith('.css'))) {
  if (path.basename(file) === 'tokens.css') continue;
  const text = (await readFile(file, 'utf8')).replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  scan(file, text, [
    [/#[0-9a-f]{3,8}\b/i, 'raw hex color; add a token in tokens.css'],
    [/@import\b/, '@import adds a request; CSS is inlined'],
  ]);
}

// ---------- 4. Built output: budgets + HTML structure
const htmlFiles = (await walk(DIST)).filter((f) => f.endsWith('.html'));
if (htmlFiles.length === 0) fail('dist', 'no HTML found; run npm run build first');

const routes = new Set(['/']);
for (const f of htmlFiles) {
  const r = '/' + path.relative(DIST, f).split(path.sep).join('/');
  routes.add(r.replace(/index\.html$/, ''));
  routes.add(r);
}
const files = new Set((await walk(DIST)).map((f) => '/' + path.relative(DIST, f).split(path.sep).join('/')));

const summary = [];
for (const file of htmlFiles) {
  const html = await readFile(file, 'utf8');
  const where = rel(file);
  const gz = gzipSync(html, { level: 9 }).length;
  const br = brotliCompressSync(html).length;
  const js = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)].reduce((n, m) => n + m[1].length, 0);
  summary.push({ page: where, raw: html.length, gzip: gz, brotli: br, inlineJs: js });

  if (gz > BUDGETS.htmlCompressedBytes) fail(where, `${gz} B gzipped > ${BUDGETS.htmlCompressedBytes} B budget`);
  if (js > BUDGETS.inlineJsBytes) fail(where, `${js} B inline JS > ${BUDGETS.inlineJsBytes} B budget`);

  if (!/<html lang="[a-z]{2}/.test(html)) fail(where, 'missing <html lang>');
  if (!/<title>[^<]+<\/title>/.test(html)) fail(where, 'missing <title>');
  if (!/<meta name="description" content="[^"]+">/.test(html)) fail(where, 'missing meta description');
  const h1s = (html.match(/<h1[\s>]/g) || []).length;
  if (h1s !== 1) fail(where, `expected exactly one <h1>, found ${h1s}`);

  for (const m of html.matchAll(/<img\b[^>]*>/g)) {
    const tag = m[0];
    if (!/\salt="/.test(tag)) fail(where, `<img> without alt: ${tag}`);
    if (!/\swidth="\d+"/.test(tag) || !/\sheight="\d+"/.test(tag)) fail(where, `<img> without width/height (causes layout shift): ${tag}`);
  }
  for (const m of html.matchAll(/<button\b[^>]*>/g)) {
    if (!/\stype="(button|submit|reset)"/.test(m[0])) fail(where, `<button> without explicit type: ${m[0]}`);
  }
  for (const m of html.matchAll(/\s(?:href|src)="(\/[^"#?]*)/g)) {
    const target = m[1];
    if (!routes.has(target) && !files.has(target)) fail(where, `broken internal link: ${target}`);
  }
}

for (const file of await walk(path.join(DIST, 'assets')).catch(() => [])) {
  const { size } = await stat(file);
  if (size > BUDGETS.assetBytes) fail(rel(file), `${size} B > ${BUDGETS.assetBytes} B asset budget`);
}

// ---------- 5. Security headers present and strict
const headers = await readFile(path.join(DIST, '_headers'), 'utf8').catch(() => '');
for (const required of ["require-trusted-types-for 'script'", "default-src 'none'", "frame-ancestors 'none'", "base-uri 'none'"]) {
  if (!headers.includes(required)) fail('dist/_headers', `CSP missing ${required}`);
}
if (/unsafe-inline|unsafe-eval|unsafe-hashes|\*(?![.\w])/.test(headers.split('\n').find((l) => l.includes('Content-Security-Policy')) ?? '')) fail('dist/_headers', 'CSP must not use unsafe-inline / unsafe-eval / unsafe-hashes or bare * wildcards');

// ---------- Report
console.table(summary);
if (failures.length) {
  console.error(`\n✗ ${failures.length} gate failure(s):\n` + failures.map((f) => `  - ${f}`).join('\n'));
  process.exit(1);
}
console.log(`\n✓ All gates passed (${htmlFiles.length} pages).`);
