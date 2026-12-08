// Runs after `astro build` (called by the Astro integration's astro:build:done hook).
//  1. Hashes every inline <script>/<style> in dist/ and writes a strict CSP (with Trusted Types)
//     as a response header: dist/_headers (Netlify, Cloudflare Pages) and .vercel/output (Vercel).
//  2. Emits sitemap.xml, robots.txt and llms.txt so agents can read the site without rendering it.
//  3. Writes build-report.json (pages, titles, descriptions) for the checks and tests.

import { readFile, writeFile, mkdir, rm, readdir, cp } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

export async function postbuild({ root = process.cwd(), dist = path.join(root, 'dist'), logger = console.log } = {}) {
const ROOT = root;
const DIST = dist;
const VERCEL_OUT = path.join(ROOT, '.vercel', 'output');

const config = JSON.parse(await readFile(path.join(ROOT, 'instant.config.json'), 'utf8'));
const site = JSON.parse(await readFile(path.join(ROOT, 'src/data/site.json'), 'utf8'));

const cspHash = (s) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`;
const escapeXml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);
const decode = (s) =>
  s.replace(/&(amp|lt|gt|quot|#39|#x27);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'" })[e]);

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else out.push(full);
  }
  return out;
}

const htmlFiles = (await walk(DIST)).filter((f) => f.endsWith('.html')).sort();
const scriptHashes = new Set();
const styleHashes = new Set();
const pages = [];

for (const file of htmlFiles) {
  const html = await readFile(file, 'utf8');
  for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    const [, attrs, body] = m;
    if (/\bsrc=/.test(attrs) || /type="application\/(ld\+)?json"/.test(attrs)) continue; // external or data, not executed
    scriptHashes.add(cspHash(body));
  }
  for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)) styleHashes.add(cspHash(m[1]));

  const rel = '/' + path.relative(DIST, file).split(path.sep).join('/');
  const route = rel === '/404.html' ? null : rel.replace(/index\.html$/, '');
  pages.push({
    route,
    file: rel,
    title: decode(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? ''),
    description: decode(html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? ''),
    noindex: /<meta name="robots" content="[^"]*noindex/.test(html) || route === null,
  });
}

// ---- Agent / crawler files
const listed = pages.filter((p) => !p.noindex);
const abs = (route) => new URL(route, site.url).href;
await writeFile(
  path.join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    listed.map((p) => `  <url><loc>${escapeXml(abs(p.route))}</loc></url>`).join('\n') +
    `\n</urlset>\n`
);
await writeFile(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${abs('/sitemap.xml')}\n`);
await writeFile(
  path.join(DIST, 'llms.txt'),
  `# ${site.name}\n\n> ${site.description}\n\n## Pages\n\n` +
    listed.map((p) => `- [${p.title}](${abs(p.route)}): ${p.description}`).join('\n') +
    '\n'
);

// ---- Security + cache headers
const extra = (d) => (config.csp?.[d] ?? []).join(' ');
const withExtra = (d, base) => `${d} ${[base, extra(d)].filter(Boolean).join(' ')}`;
const csp = [
  "default-src 'none'",
  `script-src 'self' ${[...scriptHashes].join(' ')}`.trim(),
  `style-src ${[...styleHashes].join(' ') || "'none'"}`,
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

const block = (pattern, headers) => `${pattern}\n${Object.entries(headers).map(([k, v]) => `  ${k}: ${v}`).join('\n')}\n`;
await writeFile(path.join(DIST, '_headers'), block('/*', globalHeaders) + '\n' + block('/assets/*', assetHeaders));

// Vercel: Build Output API v3 (static files + routes carrying the same headers).
await rm(VERCEL_OUT, { recursive: true, force: true });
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

await writeFile(path.join(ROOT, 'build-report.json'), JSON.stringify({ builtAt: new Date().toISOString(), pages, csp }, null, 2));
logger(`postbuild: ${pages.length} pages, ${scriptHashes.size} script + ${styleHashes.size} style hashes → _headers, .vercel/output, llms.txt`);
}
