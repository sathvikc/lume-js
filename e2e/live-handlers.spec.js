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

// The page's own click listener runs before on()'s and edits the button.
// The browser runs microtasks between the two, so bindLive() reacts mid-click.
for (const [edit, change, first, second] of [
  ['another binding attribute changes', el => { el.dataset.ariaExpanded = 'open'; }, [1, 0], [2, 0]],
  ['data-onclick is removed', el => { el.removeAttribute('data-onclick'); }, [0, 0], [0, 0]],
  ['data-onclick names another action', el => { el.dataset.onclick = 'other'; }, [0, 0], [0, 1]],
]) {
  test(`mid-click, ${edit}: this click ${JSON.stringify(first)}, the next ${JSON.stringify(second)}`, async ({ page }) => {
    await page.evaluate(source => {
      window.stop();
      const main = document.querySelector('main');
      main.innerHTML = '<button id="btn" data-onclick="save">Menu</button>';
      const change = new Function(`return ${source}`)();
      main.firstChild.addEventListener('click', e => change(e.currentTarget), { once: true });
      window.startLive();
    }, change.toString());
    await page.locator('#btn').click();
    expect(await runs(page)).toEqual(first);
    await page.locator('#btn').click();
    expect(await runs(page)).toEqual(second);
  });
}

test('stopping bindLive() detaches the listener', async ({ page }) => {
  await page.evaluate(() => window.stop());
  await page.locator('#btn').click();
  expect(await runs(page)).toEqual([0, 0]);
});
