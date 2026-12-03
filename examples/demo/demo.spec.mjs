// Reference tests for the demo pages. Copy into tests/app/ together with the pages if you restore the demo.
import { test, expect } from '@playwright/test';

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

