import { test, expect, type Page } from '@playwright/test';
import { center, lineOf, tasks, touchDrag } from './helpers';

const tomorrowLines = (page: Page) => page.getByRole('textbox', { name: 'Tomorrow task', exact: true });
const tomorrowToggle = (page: Page) => page.getByRole('button', { name: 'Tomorrow', exact: true });

async function writeGroup(page: Page) {
  await page.getByRole('textbox', { name: 'New task', exact: true }).click();
  await page.keyboard.type('Reply to Y');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  for (const line of ['say travel', 'say remote', 'ask about dates']) {
    await page.keyboard.type(line);
    await page.keyboard.press('Enter');
  }
  await page.keyboard.press('Enter'); // an empty detail: Return ends the group
  await page.keyboard.type('next thing');
  await page.keyboard.press('Enter');
  await expect(tasks(page)).toHaveCount(5);
}

test('a group is written, crossed off and re-struck as one', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 7, 10, 0));
  await page.goto('/');
  await writeGroup(page);
  await expect(lineOf(tasks(page).nth(1))).toHaveAttribute('data-indent', '1');
  await expect(lineOf(tasks(page).nth(4))).toHaveAttribute('data-indent', '0');

  await page.getByRole('button', { name: 'Cross off Reply to Y', exact: true }).click();
  for (const i of [0, 1, 2, 3]) await expect(lineOf(tasks(page).nth(i))).toHaveAttribute('data-done', 'true');
  await expect(lineOf(tasks(page).nth(4))).toHaveAttribute('data-done', 'false');

  await page.getByRole('button', { name: 'Cross off Reply to Y', exact: true }).click();
  for (const i of [0, 1, 2, 3]) await expect(lineOf(tasks(page).nth(i))).toHaveAttribute('data-done', 'false');
});

test('desktop: a lifted group shows its details, drags into Tomorrow together, and bins as one', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'phone', 'mouse drag');
  await page.clock.setFixedTime(new Date(2026, 11, 7, 10, 0));
  await page.goto('/');
  await writeGroup(page);

  // Lift the main line by its grip and hold it mid-drag, to see the overlay and the dimmed details.
  const main = lineOf(tasks(page).nth(0));
  await main.hover();
  const from = await center(main.getByRole('button', { name: 'Reorder', exact: true }));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 8, from.y + 40, { steps: 6 });
  await expect(page.locator('.drag-overlay')).toContainText('+ 1 more');
  await expect(lineOf(tasks(page).nth(1))).toHaveAttribute('data-dimmed', 'true');
  await page.screenshot({ path: 'e2e/screenshots/desktop-group-lifted.png', animations: 'disabled' });
  const to = await center(tomorrowToggle(page));
  await page.mouse.move(to.x, to.y, { steps: 20 });
  await page.mouse.up();

  await expect(tomorrowLines(page)).toHaveCount(4);
  await expect(tasks(page)).toHaveCount(1);

  await tomorrowLines(page).nth(0).hover();
  const grip = await center(lineOf(tomorrowLines(page).nth(0)).getByRole('button', { name: 'Reorder', exact: true }));
  const bin = await center(page.locator('.bin'));
  await page.mouse.move(grip.x, grip.y);
  await page.mouse.down();
  await page.mouse.move(grip.x + 8, grip.y, { steps: 4 });
  await page.mouse.move(bin.x, bin.y, { steps: 20 });
  await page.mouse.up();
  const slip = page.locator('.slip-region');
  await expect(slip).toContainText('binned “Reply to Y” + 3');
  await slip.getByRole('button', { name: 'undo', exact: true }).click();
  await expect(tomorrowLines(page)).toHaveCount(4);
});

test('phone: ⇥ makes a detail, and a long-pressed group bins as one', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'phone', 'touch drag and the keyboard bar');
  await page.clock.setFixedTime(new Date(2026, 11, 7, 10, 0));
  await page.goto('/');
  await page.getByRole('textbox', { name: 'New task', exact: true }).click();
  await page.keyboard.type('Reply to Y');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Make sub-step', exact: true }).click();
  await page.keyboard.type('say travel');
  await page.keyboard.press('Enter');
  await expect(lineOf(tasks(page).nth(1))).toHaveAttribute('data-indent', '1');
  await page.getByRole('heading', { level: 1 }).click(); // leave the line so the keyboard bar goes

  const bin = page.locator('.bin');
  await touchDrag(page, lineOf(tasks(page).nth(0)), bin, async () => {
    await page.screenshot({ path: 'e2e/screenshots/phone-group-lifted.png', animations: 'disabled' });
  });
  await expect(tasks(page)).toHaveCount(0);
  await expect(page.locator('.slip-region')).toContainText('binned “Reply to Y” + 1');
});
