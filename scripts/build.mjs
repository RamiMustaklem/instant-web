// Zero-dependency build. Output: dist/ (Netlify, Cloudflare Pages) and .vercel/output/ (Vercel Build Output API v3).
//
// What it does:
//  1. Renders pages into the layout. {{var}} is ALWAYS HTML-escaped; there is no raw-output syntax.
//  2. Inlines CSS and JS so a page needs one request.
//  3. Content-hashes files in /assets/ so they can be cached forever.
//  4. Computes sha256 hashes of every inline <script>/<style> and writes a strict CSP
//     (with Trusted Types) as a response header for each host.
//  5. Emits sitemap.xml, robots.txt and llms.txt so agents can read the site without rendering it.

import { readFile, writeFile, mkdir, rm, readdir, cp } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const VERCEL_OUT = path.join(ROOT, '.vercel', 'output');

export const config = JSON.parse(await readFile(path.join(ROOT, 'instant.config.json'), 'utf8'));

export const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const sha256 = (s) => createHash('sha256').update(s).digest('base64');
const cspHash = (s) => `'sha256-${sha256(s)}'`;

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else out.push(full);
  }
  return out;
}

function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{};,])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
}

function minifyJs(js) {
  // Deliberately conservative: drop full-line comments and blank lines only.
  return js
    .split('\n')
    .filter((line) => !/^\s*\/\//.test(line) && line.trim() !== '')
    .map((line) => line.trim())
    .join('\n');
}

function lookup(vars, key) {
  return key.split('.').reduce((obj, part) => (obj == null ? undefined : obj[part]), vars);
}

function render(template, vars, partials, file) {
  return template
    .replace(/\{\{>\s*([\w-]+)\s*\}\}/g, (_, name) => {
      if (!(name in partials)) throw new Error(`${file}: unknown partial "${name}"`);
      return render(partials[name], vars, partials, `partials/${name}.html`);
    })
    .replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, key) => {
      const value = lookup(vars, key);
      if (value === undefined) throw new Error(`${file}: missing variable "${key}"`);
      return escapeHtml(value);
    });
}

// Slots are filled with build-generated, trusted markup. Function replacers avoid `$` surprises.
const fillSlot = (html, name, value) => html.replace(`<!--slot:${name}-->`, () => value);

function routeFor(pageFile) {
  const name = path.basename(pageFile, '.html');
  if (name === 'index') return { route: '/', out: 'index.html' };
  if (name === '404') return { route: null, out: '404.html' };
  return { route: `/${name}/`, out: `${name}/index.html` };
}

export async function build() {
  await rm(DIST, { recursive: true, force: true });
  await rm(VERCEL_OUT, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });

  const site = JSON.parse(await readFile(path.join(SRC, 'data/site.json'), 'utf8'));
  const layout = await readFile(path.join(SRC, 'layout.html'), 'utf8');

  const partials = {};
  for (const f of await walk(path.join(SRC, 'partials'))) {
    partials[path.basename(f, '.html')] = (await readFile(f, 'utf8')).trim();
  }

  // ---- Static files + content-hashed assets
  const publicDir = path.join(SRC, 'public');
  const assetMap = new Map();
  for (const f of await walk(publicDir)) {
    const rel = '/' + path.relative(publicDir, f).split(path.sep).join('/');
    const data = await readFile(f);
    let outRel = rel;
    if (rel.startsWith('/assets/')) {
      const ext = path.extname(rel);
      outRel = `${rel.slice(0, -ext.length)}.${createHash('sha256').update(data).digest('hex').slice(0, 10)}${ext}`;
      assetMap.set(rel, outRel);
    }
    const dest = path.join(DIST, outRel);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, data);
  }

  // ---- Inline resources (identical on every page, so hashed once)
  const css = minifyCss(
    (await readFile(path.join(SRC, 'styles/tokens.css'), 'utf8')) +
      '\n' +
      (await readFile(path.join(SRC, 'styles/base.css'), 'utf8'))
  );
  const js = minifyJs(await readFile(path.join(SRC, 'js/app.js'), 'utf8'));
  const speculation = JSON.stringify({
    prerender: [{ where: { and: [{ href_matches: '/*' }, { not: { href_matches: '/assets/*' } }] }, eagerness: config.prerender?.eagerness ?? 'moderate' }],
  });

  const scriptHashes = new Set([cspHash(js), cspHash(speculation)]);
  const styleHashes = new Set([cspHash(css)]);

  // ---- Pages
  const pages = [];
  for (const file of (await walk(path.join(SRC, 'pages'))).filter((f) => f.endsWith('.html')).sort()) {
    const rel = path.relative(SRC, file);
    const raw = await readFile(file, 'utf8');
    const metaMatch = raw.match(/^<!--page\s+(\{[\s\S]*?\})\s*-->\s*/);
    if (!metaMatch) throw new Error(`${rel}: missing <!--page {...}--> header`);
    const page = JSON.parse(metaMatch[1]);
    for (const key of ['title', 'description']) {
      if (!page[key]) throw new Error(`${rel}: page header needs "${key}"`);
    }
    const { route, out } = routeFor(file);
    const canonical = new URL(route ?? '/', site.url).href;
    const vars = { site, page, canonical };

    const body = render(raw.slice(metaMatch[0].length), vars, partials, rel);
    const jsonld = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: page.title,
      description: page.description,
      url: canonical,
      isPartOf: { '@type': 'WebSite', name: site.name, url: site.url },
    }).replace(/</g, '\\u003c');

    let html = render(layout, vars, partials, 'layout.html');
    html = fillSlot(html, 'style', `<style>${css}</style>`);
    html = fillSlot(html, 'speculation', `<script type="speculationrules">${speculation}</script>`);
    html = fillSlot(html, 'jsonld', `<script type="application/ld+json">${jsonld}</script>`);
    html = fillSlot(html, 'content', body.trim());
    html = fillSlot(html, 'script', `<script type="module">${js}</script>`);

    if (route) {
      html = html.replaceAll(`href="${route}" data-nav`, `href="${route}" data-nav aria-current="page"`);
    }
    for (const [from, to] of assetMap) html = html.replaceAll(`"${from}"`, `"${to}"`);
    html = html.replace(/\n\s*\n/g, '\n');

    const dest = path.join(DIST, out);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, html);
    pages.push({ route, out, title: page.title, description: page.description, canonical });
  }

  // ---- Agent / crawler files
  const listed = pages.filter((p) => p.route);
  await writeFile(
    path.join(DIST, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      listed.map((p) => `  <url><loc>${escapeHtml(p.canonical)}</loc></url>`).join('\n') +
      `\n</urlset>\n`
  );
  await writeFile(
    path.join(DIST, 'robots.txt'),
    `User-agent: *\nAllow: /\nSitemap: ${new URL('/sitemap.xml', site.url).href}\n`
  );
  await writeFile(
    path.join(DIST, 'llms.txt'),
    `# ${site.name}\n\n> ${site.description}\n\n## Pages\n\n` +
      listed.map((p) => `- [${p.title}](${p.canonical}): ${p.description}`).join('\n') +
      '\n'
  );

  // ---- Security + cache headers
  const extra = (directive) => (config.csp?.[directive] ?? []).join(' ');
  const withExtra = (directive, base) => `${directive} ${[base, extra(directive)].filter(Boolean).join(' ')}`;
  const csp = [
    "default-src 'none'",
    `script-src ${[...scriptHashes].join(' ')}`,
    `style-src ${[...styleHashes].join(' ')}`,
    withExtra('img-src', "'self' data:"),
    withExtra('font-src', "'self'"),
    withExtra('connect-src', "'self'"),
    "manifest-src 'self'",
    withExtra('form-action', "'self'"),
    ...(config.csp?.['frame-src']?.length ? [`frame-src ${extra('frame-src')}`] : []),
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "require-trusted-types-for 'script'",
    "trusted-types 'none'",
  ].join('; ');

  const globalHeaders = {
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Cache-Control': 'public, max-age=0, must-revalidate',
  };
  const assetHeaders = { 'Cache-Control': 'public, max-age=31536000, immutable' };

  // Netlify + Cloudflare Pages: _headers file in the publish directory.
  const block = (pattern, headers) =>
    `${pattern}\n${Object.entries(headers).map(([k, v]) => `  ${k}: ${v}`).join('\n')}\n`;
  await writeFile(path.join(DIST, '_headers'), block('/*', globalHeaders) + '\n' + block('/assets/*', assetHeaders));

  // Vercel: Build Output API v3. Static files + routes carrying the same headers.
  await mkdir(VERCEL_OUT, { recursive: true });
  await cp(DIST, path.join(VERCEL_OUT, 'static'), { recursive: true, filter: (f) => path.basename(f) !== '_headers' });
  await writeFile(
    path.join(VERCEL_OUT, 'config.json'),
    JSON.stringify(
      {
        version: 3,
        routes: [
          { src: '/(.*)', headers: globalHeaders, continue: true },
          { src: '/assets/(.*)', headers: assetHeaders, continue: true },
          { handle: 'filesystem' },
          { src: '/(.*)', status: 404, dest: '/404.html' },
        ],
      },
      null,
      2
    )
  );

  const report = { builtAt: new Date().toISOString(), pages, csp, assets: Object.fromEntries(assetMap) };
  await writeFile(path.join(ROOT, 'build-report.json'), JSON.stringify(report, null, 2));
  return report;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const report = await build();
  console.log(`Built ${report.pages.length} pages → dist/ and .vercel/output/`);
}
