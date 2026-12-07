import { test, expect, type Page } from '@playwright/test';
import { write } from './helpers';

test('write, cross off, survive reload', async ({ page }, testInfo) => {
  await page.goto('/');
  const ghost = page.getByRole('textbox', { name: 'New task' });
  await ghost.click();
  await page.keyboard.type('reply to Sam');
  await page.keyboard.press('Enter');
  await page.keyboard.type('groceries');
  await page.keyboard.press('Enter');

  const tasks = page.getByRole('textbox', { name: 'Task', exact: true });
  await expect(tasks).toHaveCount(2);
  await expect(tasks.nth(0)).toHaveValue('reply to Sam');
  await expect(tasks.nth(1)).toHaveValue('groceries');

  const first = page.locator('li.line').first();
  const box = (await first.boundingBox())!;
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + 70, y);
  await page.mouse.down();
  await page.mouse.move(box.x + 300, y + 2, { steps: 10 });
  await page.mouse.up();
  await expect(first).toHaveAttribute('data-done', 'true');

  await page.screenshot({ path: `e2e/screenshots/${testInfo.project.name}-struck.png`, fullPage: true, animations: 'disabled' });

  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Task', exact: true })).toHaveCount(2);
  await expect(page.locator('li.line').first()).toHaveAttribute('data-done', 'true');
  await expect(page.getByRole('textbox', { name: 'Task', exact: true }).nth(0)).toHaveValue('reply to Sam');
});

test('a build without sync keys shows no cloud', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Night pages', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sync', exact: true })).toHaveCount(0);
});

test('cross off and back with a click on the bullet', async ({ page }, testInfo) => {
  const phone = testInfo.project.name === 'phone';
  await page.goto('/');
  await write(page, ['reply to Sam', 'groceries']);

  const first = page.locator('li.line').first();
  const bullet = page.getByRole('button', { name: 'Cross off reply to Sam', exact: true });
  if (phone) await bullet.tap();
  else await bullet.click();
  await expect(first).toHaveAttribute('data-done', 'true');
  await expect(bullet).toHaveAttribute('aria-pressed', 'true');

  // With a mouse, the next dot previews its cross.
  if (!phone) await page.getByRole('button', { name: 'Cross off groceries', exact: true }).hover();
  await page.screenshot({ path: `e2e/screenshots/${testInfo.project.name}-bullet.png`, animations: 'disabled' });

  if (phone) await bullet.tap();
  else await bullet.click();
  await expect(first).toHaveAttribute('data-done', 'false');
  await page.reload();
  await expect(page.locator('li.line').first()).toHaveAttribute('data-done', 'false');
});

const rootPx = (page: Page) => page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));

test('desktop: two panels sit side by side at a readable width, and type grows only a little with the window', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'wide layout');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');
  await write(page, ['reply to Sam', 'groceries']);
  await page.getByRole('textbox', { name: 'New goal', exact: true }).click();
  await page.keyboard.type('finish cloud assignment');
  await page.keyboard.press('Enter');

  // A little over 1x at 1920px. The panels stop at 68rem and sit in the middle of the window.
  const root = await rootPx(page);
  expect(root).toBeCloseTo(16.7, 0);
  const book = (await page.locator('.book').boundingBox())!;
  expect(book.width).toBeCloseTo(68 * root, 0);
  expect(book.x + book.width / 2).toBeCloseTo(960, 0);
  // Today's panel is the wider one, on the left, and the two start level.
  const left = (await page.locator('main').boundingBox())!;
  const right = (await page.locator('.more-page').boundingBox())!;
  expect(left.x).toBeLessThan(right.x);
  expect(left.width).toBeGreaterThan(right.width);
  expect(left.y).toBeCloseTo(right.y, 0);
  await page.screenshot({ path: 'e2e/screenshots/desktop-wide.png', animations: 'disabled' });

  // Crossing off takes no longer a stroke than it did on the narrower page.
  const first = page.locator('li.line').first();
  const line = (await first.boundingBox())!;
  const y = line.y + line.height / 2;
  await page.mouse.move(line.x + 70, y);
  await page.mouse.down();
  await page.mouse.move(line.x + 300, y + 2, { steps: 10 });
  await page.mouse.up();
  await expect(first).toHaveAttribute('data-done', 'true');

  // 1x at the breakpoint, so nothing jumps there, and no more than 1.125x on very wide screens.
  await page.setViewportSize({ width: 1024, height: 768 });
  expect(await rootPx(page)).toBeCloseTo(16, 0);
  await page.setViewportSize({ width: 3840, height: 2160 });
  expect(await rootPx(page)).toBe(18);
});

test('phone: text stays its normal size', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'narrow layout');
  await page.goto('/');
  expect(await rootPx(page)).toBe(16);
});

test('a long line never makes the page wider than the screen', async ({ page }) => {
  await page.goto('/');
  await write(page, ['ask if they want a template, and what it could look like for their whole team next quarter']);
  await page.getByRole('heading', { level: 1 }).click();
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(await overflow()).toBe(0);
  // Crossed off: the strike is drawn from the same measure, so it must stay inside too.
  await page.getByRole('button', { name: /^Cross off ask if/ }).click();
  expect(await overflow()).toBe(0);
});

test('a long line wraps onto more rows, shows every word, and is struck on every row', async ({ page }, testInfo) => {
  await page.goto('/');
  const words = 'eg we need to develop a template for GPs and it wants to have certain AI tools built in for the whole practice team';
  await write(page, [words, 'short']);
  await page.getByRole('heading', { level: 1 }).click();
  const tasks = page.getByRole('textbox', { name: 'Task', exact: true });
  const long = tasks.first();
  await expect(long).toHaveValue(words);

  const size = () =>
    long.evaluate((el) => {
      const row = 2.5 * parseFloat(getComputedStyle(document.documentElement).fontSize);
      return { row, height: el.getBoundingClientRect().height, hidden: el.scrollHeight - el.clientHeight, wide: el.scrollWidth - el.clientWidth };
    });
  const { row, height, hidden, wide } = await size();
  expect(height).toBeGreaterThanOrEqual(2 * row - 1); // two rows or more
  expect(Math.abs(height / row - Math.round(height / row))).toBeLessThan(0.05); // whole rows, so the ruling keeps its rhythm
  expect(hidden).toBeLessThanOrEqual(1); // no words scrolled out of sight
  expect(wide).toBeLessThanOrEqual(1);
  // A short line still takes one row.
  expect((await tasks.nth(1).boundingBox())!.height).toBeCloseTo(row, 0);

  await page.getByRole('button', { name: /^Cross off eg we need/ }).click();
  const line = page.locator('li.line').first();
  await expect(line).toHaveAttribute('data-done', 'true');
  await expect(line.locator('.strike')).toHaveCount(Math.round(height / row));
  await page.screenshot({ path: `e2e/screenshots/${testInfo.project.name}-long-line.png`, animations: 'disabled' });
});

test('a long line wraps while it is still being typed on the writing line', async ({ page }) => {
  await page.goto('/');
  const ghost = page.getByRole('textbox', { name: 'New task', exact: true });
  await ghost.click();
  await page.keyboard.type('eg we need to develop a template for GPs and it wants to have certain AI tools built in for the whole practice team');
  const { row, height, hidden } = await ghost.evaluate((el) => ({
    row: 2.5 * parseFloat(getComputedStyle(document.documentElement).fontSize),
    height: el.getBoundingClientRect().height,
    hidden: el.scrollHeight - el.clientHeight,
  }));
  expect(height).toBeGreaterThanOrEqual(2 * row - 1);
  expect(hidden).toBeLessThanOrEqual(1);
  // Written, the writing line is one row again.
  await page.keyboard.press('Enter');
  expect((await ghost.boundingBox())!.height).toBeCloseTo(row, 0);
});
