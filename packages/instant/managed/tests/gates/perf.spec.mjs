// Managed by @ramimustaklem/instant (instant sync). Do not edit. Performance gate. Thresholds come from instant.config.json.
// Profile: mobile viewport, 4x CPU slowdown, slow-4G-like network, against the local server.
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const report = JSON.parse(await readFile(path.join(ROOT, 'build-report.json'), 'utf8'));
const { performance: limits } = JSON.parse(await readFile(path.join(ROOT, 'instant.config.json'), 'utf8'));
const routes = report.pages.filter((p) => p.route).map((p) => p.route);

test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

for (const route of routes) {
  test(`perf ${route}: LCP ≤ ${limits.lcpMs} ms, CLS ≤ ${limits.cls}, no stylesheet requests, same-origin only`, async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'throttling uses the Chrome DevTools Protocol');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: (1.6 * 1024 * 1024) / 8,
      uploadThroughput: (750 * 1024) / 8,
    });

    const requests = [];
    page.on('request', (req) => requests.push(req));

    await page.goto(route, { waitUntil: 'load' });
    const metrics = await page.evaluate(
      () =>
        new Promise((resolve) => {
          let lcp = 0;
          let cls = 0;
          new PerformanceObserver((list) => {
            for (const e of list.getEntries()) lcp = e.startTime;
          }).observe({ type: 'largest-contentful-paint', buffered: true });
          new PerformanceObserver((list) => {
            for (const e of list.getEntries()) if (!e.hadRecentInput) cls += e.value;
          }).observe({ type: 'layout-shift', buffered: true });
          setTimeout(() => resolve({ lcp, cls }), 500);
        })
    );

    console.log(`${route}: LCP ${Math.round(metrics.lcp)} ms, CLS ${metrics.cls.toFixed(4)}`);
    expect(metrics.lcp, 'Largest Contentful Paint').toBeGreaterThan(0);
    expect(metrics.lcp, 'Largest Contentful Paint').toBeLessThanOrEqual(limits.lcpMs);
    expect(metrics.cls, 'Cumulative Layout Shift').toBeLessThanOrEqual(limits.cls);

    const origin = new URL(page.url()).origin;
    const foreign = requests.filter((r) => !r.url().startsWith(origin) && !r.url().startsWith('data:'));
    expect(foreign.map((r) => r.url()), 'third-party requests').toEqual([]);

    const stylesheets = requests.filter((r) => r.resourceType() === 'stylesheet');
    expect(stylesheets.map((r) => r.url()), 'external stylesheet requests (CSS must be inlined)').toEqual([]);
  });
}
