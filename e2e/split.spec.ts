import { test, expect, type Page } from '@playwright/test';
import { center, goals, lineOf, mouseDrag, tasks, write } from './helpers';

const handle = (page: Page) => page.getByRole('separator', { name: 'Resize this week', exact: true });
const weekPage = (page: Page) => page.locator('.more-page');

async function dragHandleTo(page: Page, x: number) {
  const from = await center(handle(page));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(x, from.y, { steps: 10 });
  await page.mouse.up();
}

test('desktop: drag the divider to widen Today, fold the week, drop a line on the strip, and open it again', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'wide screens only');
  await page.goto('/');
  await write(page, ['groceries', 'work on assignment']);

  const before = (await weekPage(page).boundingBox())!.width;
  const { x } = await center(handle(page));
  await dragHandleTo(page, x + 120);
  const narrower = (await weekPage(page).boundingBox())!.width;
  expect(narrower).toBeLessThan(before - 100);

  // Remembered on this device.
  await page.reload();
  await expect(handle(page)).toBeVisible();
  expect(Math.abs((await weekPage(page).boundingBox())!.width - narrower)).toBeLessThan(2);

  // Pulled almost to the edge, the week folds to a strip.
  const book = (await page.locator('.book').boundingBox())!;
  await dragHandleTo(page, book.x + book.width - 20);
  const strip = page.getByRole('button', { name: 'Open this week', exact: true });
  await expect(strip).toBeVisible();
  expect((await weekPage(page).boundingBox())!.width).toBeLessThan(80);
  await expect(page.locator('.bin')).toBeInViewport();
  await page.screenshot({ path: 'e2e/screenshots/desktop-week-folded.png', animations: 'disabled' });

  // A line dropped on the strip goes to the week.
  await mouseDrag(page, lineOf(tasks(page).nth(1)), page.locator('.week-strip span'));
  await expect(tasks(page)).toHaveCount(1);

  // Opening the strip brings the week back at the width it had.
  await strip.click();
  await expect(goals(page)).toHaveCount(1);
  await expect(goals(page).nth(0)).toHaveValue('work on assignment');
  expect(Math.abs((await weekPage(page).boundingBox())!.width - narrower)).toBeLessThan(2);

  // A double-click goes back to the first layout.
  await handle(page).dblclick();
  expect(Math.abs((await weekPage(page).boundingBox())!.width - before)).toBeLessThan(2);
});

test('desktop: the divider moves with the arrow keys and folds with Enter', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'wide screens only');
  await page.goto('/');
  const before = (await weekPage(page).boundingBox())!.width;
  await handle(page).focus();
  await page.keyboard.press('ArrowLeft');
  expect((await weekPage(page).boundingBox())!.width).toBeGreaterThan(before + 20);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Open this week', exact: true })).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'This week', level: 2, exact: true })).toBeVisible();
});

test('phone: no divider, and a week folded on a wide screen still turns open', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'phones turn pages');
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('today.split', JSON.stringify({ share: 0.3, folded: true })));
  await page.reload();
  await expect(handle(page)).toBeHidden();
  await page.getByRole('button', { name: 'this week', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'This week', level: 2, exact: true })).toBeVisible();
});
