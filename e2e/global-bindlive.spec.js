import { test, expect } from '@playwright/test';

// bindLive() from the built lume.global.js, the way a page that loads
// lume-js with one classic script tag uses it: HTML added after load gets
// bound, and its inputs write back to the store.
test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/fixtures/global-bindlive.html');
  await page.waitForFunction(() => window.ready === true);
});

test('lume.global.js exposes bindLive()', async ({ page }) => {
  expect(await page.evaluate(() => typeof window.Lume.bindLive)).toBe('function');
});

test('HTML added after load is bound and writes back to the store', async ({ page }) => {
  await expect(page.locator('#count')).toHaveText('1');
  await page.click('#swap');
  await expect(page.locator('#greeting')).toHaveText('Ada');
  await expect(page.locator('#name')).toHaveValue('Ada');

  await page.locator('#name').fill('Grace');
  await expect(page.locator('#greeting')).toHaveText('Grace');
  expect(await page.evaluate(() => window.store.name)).toBe('Grace');

  await page.evaluate(() => { window.store.count = 5; });
  await expect(page.locator('#count')).toHaveText('5');
});
