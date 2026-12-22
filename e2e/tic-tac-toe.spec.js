import { test, expect } from '@playwright/test';

test('the move history tracks the current board and can rewind after a reset', async ({ page }) => {
  await page.goto('/examples/tic-tac-toe/');
  const activeMove = page.locator('#history-list [aria-current="step"]');
  const play = cell => page.getByRole('button', { name: `Cell ${cell}`, exact: true }).press('Space');
  const rewind = () => page.getByRole('button', { name: 'Game start', exact: true }).press('Enter');

  await play(1);
  await play(2);
  await expect(activeMove).toHaveCount(1);
  await expect(activeMove).toContainText('Move #2');
  await rewind();
  await expect(activeMove).toHaveText('Game start');
  await expect(page.getByRole('button', { name: 'Cell 1', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'New Game' }).click();
  await play(3);
  await rewind();
  await expect(activeMove).toHaveText('Game start');
  await expect(page.getByRole('button', { name: 'Cell 3', exact: true })).toBeVisible();
});

test('board updates leave focus alone if it has moved to the history', async ({ page }) => {
  await page.goto('/examples/tic-tac-toe/');
  await page.getByRole('button', { name: 'Cell 1', exact: true }).evaluate(async cell => {
    cell.focus();
    cell.click();
    await Promise.resolve();
    document.querySelector('#history-list button').focus();
    await new Promise(resolve => requestAnimationFrame(resolve));
  });
  await expect(page.getByRole('button', { name: 'Game start', exact: true })).toBeFocused();
});
