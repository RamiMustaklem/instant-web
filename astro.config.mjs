// Owner-controlled. Static output tuned for "one request per page".
import { defineConfig } from 'astro/config';
import site from './src/data/site.json' with { type: 'json' };

export default defineConfig({
  site: site.url,
  output: 'static',
  trailingSlash: 'always',
  build: {
    format: 'directory',
    // All CSS is inlined into each page: no render-blocking stylesheet requests.
    inlineStylesheets: 'always',
    // Hashed, immutable files (JS chunks, images) land in /assets/.
    assets: 'assets',
  },
  // No client router, no prefetch script: navigation uses Speculation Rules (inline, in Base.astro)
  // and native cross-document view transitions (CSS).
  prefetch: false,
  devToolbar: { enabled: false },
  compressHTML: true,
});
