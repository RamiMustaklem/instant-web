import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const report = JSON.parse(await readFile(path.resolve(import.meta.dirname, '../build-report.json'), 'utf8'));
const routes = report.pages.filter((p) => p.route).map((p) => p.route);

for (const route of routes) {
  test.describe(`page ${route}`, () => {
    test('no WCAG 2.1 AA violations (light and dark)', async ({ page }) => {
      for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({ colorScheme });
        await page.goto(route);
        const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
        expect(results.violations, `${colorScheme}: ${JSON.stringify(results.violations, null, 2)}`).toEqual([]);
      }
    });

    test('no CSP violations or console errors', async ({ page }) => {
      const problems = [];
      page.on('console', (msg) => msg.type() === 'error' && problems.push(msg.text()));
      page.on('pageerror', (err) => problems.push(err.message));
      await page.addInitScript(() => {
        document.addEventListener('securitypolicyviolation', (e) =>
          console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`)
        );
      });
      await page.goto(route);
      await page.waitForLoadState('networkidle');
      expect(problems).toEqual([]);
    });

    test('Trusted Types blocks HTML injection', async ({ page }) => {
      await page.goto(route);
      const outcome = await page.evaluate(() => {
        try {
          document.body.insertAdjacentHTML('beforeend', '<img src=x>');
          return 'allowed';
        } catch {
          return 'blocked';
        }
      });
      expect(outcome).toBe('blocked');
    });

    test('first Tab reaches the skip link, which moves focus to main', async ({ page }) => {
      await page.goto(route);
      await page.keyboard.press('Tab');
      await expect(page.locator('a.skip')).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page.locator('main')).toBeFocused();
    });
  });
}

test('copy action writes to clipboard and announces it', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'clipboard permissions are Chromium-only in Playwright');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Copy command' }).click();
  await expect(page.getByRole('status')).toHaveText('Copied to clipboard');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('npm run verify');
});

test('popover opens without JS', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');
  await page.getByRole('button', { name: 'Show a popover' }).click();
  await expect(page.locator('#tip')).toBeVisible();
  await context.close();
});

test('unknown URL returns the 404 page', async ({ request }) => {
  const res = await request.get('/does-not-exist/');
  expect(res.status()).toBe(404);
  expect(await res.text()).toContain('Page not found');
});
