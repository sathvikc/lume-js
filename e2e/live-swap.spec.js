import { test, expect } from '@playwright/test';

// examples/live-swap: bindLive() binds HTML swapped in after load and
// keeps the store's values across swaps, including a replaced header.
test.beforeEach(async ({ page }) => {
  await page.goto('/examples/live-swap/index.html');
  await expect(page.locator('#cart-count')).toHaveText('0');
});

test('swapped-in fragments are bound and update the original header', async ({ page }) => {
  await page.click('[data-swap="products"]');
  const add = page.locator('#main [data-add]').first();
  await add.click();
  await add.click();
  await expect(page.locator('#main b')).toHaveText('2');
  await expect(page.locator('#cart-count')).toHaveText('2');
});

test('two-way input in a swapped fragment writes to the store', async ({ page }) => {
  await page.click('[data-swap="profile"]');
  await page.locator('#name-input').fill('Grace');
  await expect(page.locator('#site-header strong span')).toHaveText('Grace');

  await page.click('[data-swap="cart"]');
  await expect(page.locator('#cart-summary')).toHaveText('0 items for Grace.');
});

test('a replaced header shows the current values', async ({ page }) => {
  await page.click('[data-swap="products"]');
  await page.locator('#main [data-add]').first().click();
  await page.click('[data-swap="header"]');
  await expect(page.locator('#site-header .stamp')).toHaveText('(new header from the server)');
  await expect(page.locator('#cart-count')).toHaveText('1');

  await page.click('[data-swap="products"]');
  await page.locator('#main [data-add]').first().click();
  await expect(page.locator('#cart-count')).toHaveText('2');
});
