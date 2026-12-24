import { test, expect } from '@playwright/test';

// on() listeners under bindLive() with real keyboard and mouse input.
test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/fixtures/live-handlers.html');
  await page.waitForFunction(() => window.ready);
});

const runs = page => page.evaluate(() => [window.runs.save, window.runs.other]);

test('a button follows its data-onclick for keyboard and mouse, and keeps focus', async ({ page }) => {
  const button = page.locator('#btn');
  await button.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await button.click();
  expect(await runs(page)).toEqual([3, 0]);
  await expect(button).toHaveAttribute('aria-expanded', 'true');

  await button.evaluate(el => { el.dataset.onclick = 'other'; });
  await page.keyboard.press('Enter');
  expect(await runs(page)).toEqual([3, 1]);
  await expect(button).toBeFocused();

  await button.evaluate(el => el.removeAttribute('data-onclick'));
  await page.keyboard.press('Enter');
  await button.click();
  expect(await runs(page)).toEqual([3, 1]);
});

test('stopping bindLive() detaches the listener', async ({ page }) => {
  await page.evaluate(() => window.stop());
  await page.locator('#btn').click();
  expect(await runs(page)).toEqual([0, 0]);
});
