// Owner-controlled. The instant() integration enforces the static, one-request-per-page build
// and writes CSP headers, sitemap and llms.txt after each build.
import { defineConfig } from 'astro/config';
import instant from '@ramimustaklem/instant/astro';
import site from './src/data/site.json' with { type: 'json' };

export default defineConfig({
  site: site.url,
  integrations: [instant()],
});
