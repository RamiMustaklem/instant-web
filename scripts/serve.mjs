// Local server that applies dist/_headers exactly like Netlify/Cloudflare do,
// so CSP and Trusted Types are enforced during development and tests.

import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT || 4173);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.avif': 'image/avif',
  '.webp': 'image/webp',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
};

function parseHeaders(text) {
  const rules = [];
  let current;
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    if (!/^\s/.test(line)) {
      const pattern = line.trim();
      const re = new RegExp('^' + pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
      current = { re, headers: {} };
      rules.push(current);
    } else if (current) {
      const i = line.indexOf(':');
      current.headers[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    }
  }
  return rules;
}

const rules = parseHeaders(await readFile(path.join(DIST, '_headers'), 'utf8'));

async function resolve(urlPath) {
  const clean = path.normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '');
  let file = path.join(DIST, clean);
  if (!file.startsWith(DIST)) return null;
  try {
    if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
    await stat(file);
    return file;
  } catch {
    return null;
  }
}

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  // Match hosts: /about → /about/
  if (!path.extname(url.pathname) && !url.pathname.endsWith('/')) {
    res.writeHead(301, { Location: url.pathname + '/' });
    return res.end();
  }
  for (const rule of rules) {
    if (rule.re.test(url.pathname)) for (const [k, v] of Object.entries(rule.headers)) res.setHeader(k, v);
  }
  let file = await resolve(url.pathname);
  let status = 200;
  if (!file || path.basename(file) === '_headers') {
    file = path.join(DIST, '404.html');
    status = 404;
  }
  res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
  res.writeHead(status);
  res.end(await readFile(file));
}).listen(PORT, () => console.log(`Serving dist/ with production headers at http://localhost:${PORT}`));
