import { test, expect } from '@playwright/test';

test('moves a single tile by position with the keyboard', async ({ page }) => {
  await page.goto('/examples/repeat-playground/');
  const tiles = page.locator('#board .tile');
  const firstTile = await tiles.first().elementHandle();

  await page.getByText('Move a tile by position', { exact: true }).press('Enter');
  await page.getByLabel('From', { exact: true }).fill('1');
  await page.getByLabel('To', { exact: true }).fill('10');
  await page.getByRole('button', { name: 'Move', exact: true }).press('Enter');

  await expect(page.locator('#tile-move-status')).toHaveText('Moved tile from position 1 to 10.');
  await expect(page.locator('#moves')).toHaveText('1');
  expect(await tiles.nth(9).evaluate((tile, first) => tile === first, firstTile)).toBe(true);
});
