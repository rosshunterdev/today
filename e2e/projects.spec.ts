import { test, expect, type Page } from '@playwright/test';
import { center, tasks } from './helpers';

const view = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const column = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const step = (page: Page, name: string) => column(page, name).getByRole('textbox', { name: 'Step', exact: true });

test('a project step goes from the board to today and back to Done', async ({ page }, testInfo) => {
  const phone = testInfo.project.name === 'phone';
  await page.clock.setFixedTime(new Date(2026, 10, 30, 10, 0));
  await page.goto('/');
  await view(page, 'Projects').click();
  await expect(page.getByRole('heading', { name: 'Projects', level: 1, exact: true })).toBeVisible();

  await page.getByRole('textbox', { name: 'New project', exact: true }).fill('Vonuts');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#project\//);

  // Phones show one column at a time; the board opens on Doing.
  if (phone) await page.getByRole('tab', { name: 'To Do', exact: true }).click();
  const newStep = page.getByRole('textbox', { name: 'New step', exact: true });
  await newStep.fill('design the logo');
  await newStep.press('Enter');
  await expect(step(page, 'To Do')).toHaveCount(1);
  await newStep.fill('pick a font');
  await newStep.press('Enter');
  await expect(step(page, 'To Do')).toHaveCount(2);

  if (phone) {
    await page.getByRole('combobox', { name: 'Move design the logo', exact: true }).selectOption('doing');
    await page.getByRole('tab', { name: 'Doing', exact: true }).click();
  } else {
    // Drag the card by its handle into the Doing column. The mouse needs several moves past the 4px threshold.
    const from = await center(page.getByRole('button', { name: 'Reorder design the logo', exact: true }));
    // Aim left of the column's middle: the dragged card's rectangle is offset from the pointer by the handle's distance from the card's centre.
    const doing = (await column(page, 'Doing').boundingBox())!;
    const to = { x: doing.x + doing.width * 0.35, y: doing.y + doing.height / 2 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 8, from.y, { steps: 4 });
    await page.mouse.move(to.x, to.y, { steps: 20 });
    await page.mouse.up();
  }
  await expect(step(page, 'Doing')).toHaveValue('design the logo');
  // Phones show one column at a time: look at To Do, then come back to Doing for the screenshot and Focus.
  if (phone) await page.getByRole('tab', { name: 'To Do', exact: true }).click();
  await expect(step(page, 'To Do')).toHaveValue('pick a font');
  if (phone) await page.getByRole('tab', { name: 'Doing', exact: true }).click();
  await page.screenshot({ path: `e2e/screenshots/${testInfo.project.name}-board.png`, animations: 'disabled' });

  await page.getByRole('button', { name: 'Focus', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Focus', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'design the logo', exact: true })).toBeVisible();
  await page.screenshot({ path: `e2e/screenshots/${testInfo.project.name}-focus.png`, animations: 'disabled' });
  await page.getByRole('button', { name: 'Exit', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Focus', exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: '→ Today', exact: true }).click();
  await expect(column(page, 'Doing').getByText('On today', { exact: true })).toBeVisible();
  await view(page, 'Today').click();
  await expect(tasks(page)).toHaveCount(1);
  await expect(tasks(page).first()).toHaveValue('design the logo');

  // Cross it off with the line's ring, as the bullet test does.
  const ring = page.getByRole('button', { name: 'Cross off design the logo', exact: true });
  if (phone) await ring.tap();
  else await ring.click();
  await expect(page.locator('li.line').first()).toHaveAttribute('data-done', 'true');

  await view(page, 'Projects').click();
  // The finished step is gone from the overview's next task; the next one waits behind it.
  await expect(page.getByText('pick a font', { exact: true })).toBeVisible();
  await page.screenshot({ path: `e2e/screenshots/${testInfo.project.name}-projects.png`, animations: 'disabled' });
  await page.getByRole('link', { name: /Vonuts/ }).click();
  if (phone) await page.getByRole('tab', { name: 'Done', exact: true }).click();
  await expect(step(page, 'Done')).toHaveValue('design the logo');
});
