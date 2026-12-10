// Astro integration. Use in astro.config.mjs:  integrations: [instant()]
//  - forces the build settings that make pages "one request": inlined CSS, /assets/, no client router or prefetch script
//  - refuses UI-framework integrations (React, Vue, Svelte, …) and hydrated islands
//  - after the build, writes CSP headers, sitemap, robots, llms.txt and build-report.json

import { fileURLToPath } from 'node:url';
import { postbuild } from './postbuild.mjs';

const FRAMEWORK_INTEGRATIONS = /^@astrojs\/(react|preact|vue|svelte|solid-js|lit|alpinejs)$|^(astro-htmx|@astrojs\/partytown)$/;

export default function instant() {
  let root;
  return {
    name: '@ramimustaklem/instant',
    hooks: {
      'astro:config:setup': ({ config, updateConfig }) => {
        for (const integration of config.integrations) {
          if (FRAMEWORK_INTEGRATIONS.test(integration.name)) {
            throw new Error(`instant: "${integration.name}" is not allowed. Components compile to HTML; see the instant-native-first skill.`);
          }
        }
        updateConfig({
          output: 'static',
          trailingSlash: 'always',
          build: { format: 'directory', inlineStylesheets: 'always', assets: 'assets' },
          prefetch: false,
          devToolbar: { enabled: false },
          compressHTML: true,
        });
      },
      'astro:config:done': ({ config }) => {
        root = fileURLToPath(config.root);
        if (config.output !== 'static') throw new Error('instant: output must be "static".');
        if (config.build.inlineStylesheets !== 'always') throw new Error('instant: build.inlineStylesheets must be "always".');
        if (!config.site) throw new Error('instant: set `site` in astro.config.mjs (canonical URLs, sitemap, llms.txt).');
      },
      'astro:build:done': async ({ dir, logger }) => {
        await postbuild({ root, dist: fileURLToPath(dir), logger: (m) => logger.info(m) });
      },
    },
  };
}
