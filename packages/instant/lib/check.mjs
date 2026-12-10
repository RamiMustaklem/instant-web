// Deterministic gates (`instant check`). Any failure exits 1 and blocks the commit/deploy.
// Run after the build (`instant gate` does both). Browser checks (axe, CSP at runtime, LCP/CLS) live in tests/gates/.
//
//  1. Source rules for .astro / .ts / .js / .css (security, no frameworks, native-first).
//  2. Native-first advisor: JS patterns that have a built-in HTML/CSS equivalent (warnings).
//  3. Built output: budgets (HTML + JS per page), HTML structure, links, CSP strictness.

import { readFile, readdir, stat } from 'node:fs/promises';
import { gzipSync, brotliCompressSync } from 'node:zlib';
import path from 'node:path';

const ROOT = process.cwd();
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const { budgets } = JSON.parse(await readFile(path.join(ROOT, 'instant.config.json'), 'utf8'));

const failures = [];
const advice = [];
const fail = (where, msg) => failures.push(`${where}: ${msg}`);

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else out.push(full);
  }
  return out;
}
const rel = (f) => path.relative(ROOT, f);
const lineOf = (text, index) => text.slice(0, index).split('\n').length;
const blankComments = (text) =>
  text
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
    .replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:'"`])\/\/[^\n]*/g, (c, p) => p + ' '.repeat(c.length - p.length));

function scan(file, text, rules, sink = 'fail') {
  for (const [pattern, message] of rules) {
    for (const m of text.matchAll(new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g'))) {
      const where = `${rel(file)}:${lineOf(text, m.index)}`;
      if (sink === 'fail') fail(where, message);
      else advice.push(`${where}: ${message}`);
    }
  }
}

// ---------- 1. Source rules
const sources = (await walk(SRC)).filter((f) => /\.(astro|ts|js|mjs|css)$/.test(f));
const inLayouts = (f) => rel(f).startsWith('src/layouts/');

const SECURITY = [
  [/\.(innerHTML|outerHTML)\s*=/, 'HTML string sink; build nodes with createElement/textContent'],
  [/insertAdjacentHTML\s*\(/, 'HTML string sink; use insertAdjacentElement/textContent'],
  [/document\.write(ln)?\s*\(/, 'document.write is banned'],
  [/\beval\s*\(/, 'eval is banned'],
  [/new\s+Function\s*\(/, 'new Function is banned'],
  [/set(Timeout|Interval)\s*\(\s*['"`]/, 'string timers are eval'],
  [/\bimport\s*\(?\s*['"]https?:/, 'no network imports; ship local code only'],
  [/javascript:/i, 'javascript: URLs are banned'],
];
const ASTRO_ONLY = [
  [/\bclient:(load|idle|visible|media|only)\b/, 'no hydrated islands; use plain HTML + a component <script> (see add-interaction skill)'],
  [/\bdefine:vars\b/, 'define:vars emits inline styles/scripts the CSP blocks; pass data via data-* attributes'],
  [/<(ClientRouter|ViewTransitions)\b/, 'no client router; cross-document view transitions are already on in CSS'],
  [/\bstyle=\s*["{]/, 'inline style attribute; use a scoped class (the CSP blocks inline styles)'],
  [/\son[a-z]+=\s*["{]/i, 'inline event handler; use a component <script> with addEventListener'],
  [/<(div|span|a)\b[^>]*\brole="button"/, 'use a real <button type="button">'],
  [/<(div|section)\b[^>]*\brole="dialog"/, 'use <dialog> (see the Modal component)'],
  [/<(button)\b(?![^>]*\btype=)[^>]*>/, '<button> needs an explicit type="button" or "submit"'],
  [/<img\b(?![^>]*\balt=)[^>]*>/, '<img> without alt (or use astro:assets <Image>)'],
  [/<img\b(?![^>]*\bwidth=)[^>]*>/, '<img> without width/height causes layout shift (or use astro:assets <Image>)'],
  [/\bTODO\b/, 'unfinished TODO placeholder'],
];
const LAYOUT_ONLY = [
  [/\bset:html\b/, 'set:html outputs raw HTML; only layouts may use it (for JSON-LD). Render with {expressions}, which escape'],
  [/\bis:inline\b/, 'is:inline bypasses bundling and the CSP hash step; only layouts may use it'],
];
const FRAMEWORKS = /from\s+['"](react|react-dom|preact|vue|svelte|solid-js|@astrojs\/(react|preact|vue|svelte|solid-js|lit|alpinejs)|alpinejs|htmx\.org|jquery)['"/]/;

for (const file of sources) {
  const text = blankComments(await readFile(file, 'utf8'));
  scan(file, text, SECURITY);
  if (FRAMEWORKS.test(text)) fail(rel(file), 'UI frameworks are not allowed; compile to HTML with Astro components');
  if (file.endsWith('.astro')) {
    scan(file, text, ASTRO_ONLY);
    if (!inLayouts(file)) scan(file, text, LAYOUT_ONLY);
  }
  if (path.basename(file) !== 'tokens.css') {
    const offsetText = file.endsWith('.css') ? text : text.replace(/<style\b[^>]*>[\s\S]*?<\/style>|[\s\S]/g, (c) => (c.startsWith('<style') ? c : c === '\n' ? '\n' : ' '));
    scan(file, offsetText, [
      [/#[0-9a-f]{3,8}\b/i, 'raw hex color; add a token in src/styles/tokens.css'],
      [/\brgba?\(|\bhsla?\(|\boklch\(/i, 'raw color function; add a token in src/styles/tokens.css'],
      [/@import\s+['"]?https?:/, 'no remote CSS'],
    ]);
  }
}

// ---------- 2. Native-first advisor (warnings; the reviewer agent treats unjustified ones as findings)
const NATIVE = [
  [/classList\.toggle\(|\.hidden\s*=|\.style\.display\s*=/, 'toggling visibility in JS → <details>/<summary>, Popover API, or <dialog>'],
  [/addEventListener\(\s*['"]scroll['"]/, 'scroll listener → position: sticky, IntersectionObserver, or CSS scroll-driven animations'],
  [/getBoundingClientRect\(\)/, 'manual positioning → CSS anchor positioning or the Popover API'],
  [/\.scroll(By|To|Left)\b/, 'scripted scrolling/carousel → CSS scroll-snap'],
  [/preventDefault\(\)[\s\S]{0,200}\.test\(|\.setCustomValidity\(/, 'custom validation → required/pattern/type + :user-invalid'],
  [/\.showModal\(\)|\.close\(\)/, 'opening/closing dialogs in JS → <button commandfor="id" command="show-modal">'],
  [/showPopover\(\)|hidePopover\(\)|togglePopover\(\)/, 'popover via JS → <button popovertarget="id">'],
  [/matchMedia\(\s*['"]\(prefers-color-scheme/, 'theme detection in JS → light-dark() tokens + color-scheme'],
  [/fetch\(/, 'client-side fetch: can this be rendered at build time instead?'],
];
for (const file of sources.filter((f) => /\.(astro|ts|js|mjs)$/.test(f))) {
  const text = blankComments(await readFile(file, 'utf8'));
  const scripts = file.endsWith('.astro')
    ? text.replace(/<script\b[^>]*>[\s\S]*?<\/script>|[\s\S]/g, (c) => (c.startsWith('<script') ? c : c === '\n' ? '\n' : ' '))
    : text;
  scan(file, scripts, NATIVE, 'advice');
}

// ---------- 3. Built output
const htmlFiles = (await walk(DIST)).filter((f) => f.endsWith('.html'));
if (htmlFiles.length === 0) fail('dist', 'no HTML found; run `pnpm build` first');
const files = new Set((await walk(DIST)).map((f) => '/' + path.relative(DIST, f).split(path.sep).join('/')));
const exists = (url) => files.has(url) || files.has(url.replace(/\/?$/, '/index.html')) || url === '/';

const summary = [];
for (const file of htmlFiles) {
  const html = await readFile(file, 'utf8');
  const where = rel(file);
  const gz = gzipSync(html, { level: 9 }).length;

  let js = 0;
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    const [, attrs, body] = m;
    if (/type="(application\/(ld\+)?json|speculationrules)"/.test(attrs)) continue;
    const src = attrs.match(/\bsrc="([^"]+)"/)?.[1];
    if (src) {
      if (/^(https?:)?\/\//.test(src)) fail(where, `third-party script: ${src}`);
      else js += (await stat(path.join(DIST, src)).catch(() => ({ size: 0 }))).size;
    } else js += body.length;
  }
  summary.push({ page: where, raw: html.length, gzip: gz, brotli: brotliCompressSync(html).length, js });

  if (gz > budgets.htmlGzipBytes) fail(where, `${gz} B gzipped > ${budgets.htmlGzipBytes} B budget`);
  if (js > budgets.inlineJsBytes) fail(where, `${js} B of JS > ${budgets.inlineJsBytes} B budget`);
  if (/<link\b[^>]*rel="stylesheet"/.test(html)) fail(where, 'external stylesheet; CSS must be inlined (build.inlineStylesheets)');
  if (/<link\b[^>]*href="(https?:)?\/\//.test(html.replace(/<link rel="canonical"[^>]*>/, ''))) fail(where, 'third-party <link>');

  if (!/<html lang="[a-z]{2}/.test(html)) fail(where, 'missing <html lang>');
  if (!/<title>[^<]+<\/title>/.test(html)) fail(where, 'missing <title>');
  if (!/<meta name="description" content="[^"]+"/.test(html)) fail(where, 'missing meta description');
  if (/\bTODO\b/.test(html)) fail(where, 'unfinished TODO in the output (check src/data/ too)');
  const h1s = (html.match(/<h1[\s>]/g) || []).length;
  if (h1s !== 1) fail(where, `expected exactly one <h1>, found ${h1s}`);
  for (const m of html.matchAll(/<img\b[^>]*>/g)) {
    if (!/\salt=/.test(m[0])) fail(where, `<img> without alt: ${m[0].slice(0, 80)}`);
    if (!/\swidth=/.test(m[0]) || !/\sheight=/.test(m[0])) fail(where, `<img> without width/height: ${m[0].slice(0, 80)}`);
  }
  for (const m of html.matchAll(/\s(?:href|src)="(\/[^"#?]*)"/g)) {
    if (!exists(m[1])) fail(where, `broken internal link: ${m[1]}`);
  }
}

for (const file of await walk(path.join(DIST, 'assets'))) {
  const { size } = await stat(file);
  if (size > budgets.assetBytes) fail(rel(file), `${size} B > ${budgets.assetBytes} B asset budget`);
}

const headers = await readFile(path.join(DIST, '_headers'), 'utf8').catch(() => '');
const cspLine = headers.split('\n').find((l) => l.includes('Content-Security-Policy')) ?? '';
for (const required of ["require-trusted-types-for 'script'", "default-src 'none'", "frame-ancestors 'none'", "base-uri 'none'"]) {
  if (!cspLine.includes(required)) fail('dist/_headers', `CSP missing ${required}`);
}
if (/unsafe-inline|unsafe-eval|unsafe-hashes|\s\*(\s|;|$)/.test(cspLine)) fail('dist/_headers', 'CSP must not use unsafe-* or bare * wildcards');

const siteJson = JSON.parse(await readFile(path.join(ROOT, 'src/data/site.json'), 'utf8').catch(() => '{}'));
if (/example\.(com|org)/.test(siteJson.url ?? '')) advice.push('src/data/site.json: url is still a placeholder; set the real domain before deploying');

// ---------- Report
console.table(summary);
if (advice.length) {
  console.log(`\n⚠ Advice (${advice.length}). Prefer the native option, fix it, or justify it in the PR:\n` + advice.map((a) => `  - ${a}`).join('\n'));
}
if (failures.length) {
  console.error(`\n✗ ${failures.length} gate failure(s):\n` + failures.map((f) => `  - ${f}`).join('\n'));
  process.exit(1);
}
console.log(`\n✓ All gates passed (${htmlFiles.length} pages).`);
