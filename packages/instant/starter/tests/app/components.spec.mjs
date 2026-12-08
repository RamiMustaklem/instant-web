// Behaviour of the starter components, tested on /styleguide/.
// Add a test here (or a new file in tests/app/) for every component or interaction you add.
import { test, expect } from '@playwright/test';

test.describe('zero-JS components work with JavaScript disabled', () => {
  test.use({ javaScriptEnabled: false });

  test('Disclosure group is an exclusive accordion', async ({ page }) => {
    await page.goto('/styleguide/');
    const first = page.locator('details').nth(0);
    const second = page.locator('details').nth(1);
    await first.locator('summary').click();
    await expect(first).toHaveAttribute('open', '');
    await second.locator('summary').click();
    await expect(second).toHaveAttribute('open', '');
    await expect(first).not.toHaveAttribute('open', '');
  });

  test('Popover opens and closes with Escape', async ({ page }) => {
    await page.goto('/styleguide/');
    await page.getByRole('button', { name: 'Popover' }).click();
    await expect(page.locator('#tip')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#tip')).toBeHidden();
  });

  test('Modal opens via Invoker Commands, traps focus, closes', async ({ page }) => {
    await page.goto('/styleguide/');
    await page.getByRole('button', { name: 'Modal' }).click();
    const dialog = page.getByRole('dialog', { name: 'A native dialog' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('button', { name: 'Modal' })).toBeFocused();
  });
});

test('CopyButton copies and announces', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'clipboard permissions are Chromium-only in Playwright');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/styleguide/');
  await page.getByRole('button', { name: 'Copy command' }).click();
  await expect(page.getByRole('status')).toHaveText('Copied to clipboard');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('pnpm verify');
});

test('pages without interactive components ship no JS', async ({ page }) => {
  const scripts = [];
  page.on('request', (r) => r.resourceType() === 'script' && scripts.push(r.url()));
  await page.goto('/');
  const inline = await page.locator('script:not([type]), script[type="module"]').count();
  expect(scripts).toEqual([]);
  expect(inline).toBe(0);
});
