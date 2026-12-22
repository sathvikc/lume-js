import { test, expect } from '@playwright/test';

// Typing into bound inputs in a real browser: what the store receives and
// which store or key an edit reaches. jsdom can't type a half-finished
// number or report the moves these cases depend on.
test.beforeEach(async ({ page }) => {
  await page.goto('/e2e/fixtures/inputs.html');
  await page.waitForFunction(() => window.ready);
});

const read = (page, expr) => page.evaluate(expr);

for (const [typed, expected] of [['1e-3', 0.001], ['1e2', 100], ['-2.5', -2.5], ['42', 42]]) {
  test(`typing ${typed} into a number field stores ${expected}`, async ({ page }) => {
    const input = page.locator('#num');
    await input.pressSequentially(typed);
    await expect(input).toHaveValue(typed);
    expect(await read(page, () => window.numbers.n)).toBe(expected);
    expect(await read(page, () => document.getElementById('num').valueAsNumber)).toBe(expected);
  });
}

test('clearing a number field stores NaN and leaves it empty', async ({ page }) => {
  const input = page.locator('#num');
  await input.pressSequentially('7');
  await input.fill('');
  await expect(input).toHaveValue('');
  expect(await read(page, () => Number.isNaN(window.numbers.n))).toBe(true);
});

test('a live input writes to its new key after data-bind changes, and to none once removed', async ({ page }) => {
  const input = page.locator('#live-input');
  await page.evaluate(() => { document.getElementById('live-input').dataset.bind = 'shipping'; });
  await expect(input).toHaveValue('B');

  await input.fill('edit');
  expect(await read(page, () => [window.outer.billing, window.outer.shipping])).toEqual(['A', 'edit']);

  await page.evaluate(() => { document.getElementById('live-input').removeAttribute('data-bind'); });
  await page.evaluate(() => new Promise(r => setTimeout(r)));
  await input.fill('after');
  expect(await read(page, () => [window.outer.billing, window.outer.shipping])).toEqual(['A', 'edit']);
});

test('an input moved into a nested scope writes only to the inner store', async ({ page }) => {
  await page.evaluate(() => {
    document.getElementById('scope').appendChild(document.getElementById('mover'));
  });
  const input = page.locator('#mover');
  await expect(input).toHaveValue('inner');

  await input.fill('typed');
  expect(await read(page, () => [window.inner.q, window.outer.q])).toEqual(['typed', 'outer']);
  await expect(page.locator('#inner-out')).toHaveText('typed');
});
