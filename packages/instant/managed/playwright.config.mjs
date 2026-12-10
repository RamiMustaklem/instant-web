// Managed by @ramimustaklem/instant (instant sync). Do not edit.
import { defineConfig } from '@playwright/test';

const PORT = 4173;

export default defineConfig({
  testDir: 'tests',
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Set CHROME_PATH to use an installed Chrome instead of `npx playwright install chromium`.
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  webServer: {
    command: 'node node_modules/@ramimustaklem/instant/bin/instant.mjs serve',
    port: PORT,
    reuseExistingServer: !process.env.CI,
  },
});
