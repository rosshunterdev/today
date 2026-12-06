import { test, expect, type Page } from '@playwright/test';
import { lineOf, mouseDrag, write } from './helpers';

const view = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const jobs = (page: Page) => page.getByRole('textbox', { name: 'Job', exact: true });
const todayLines = (page: Page) => page.getByRole('textbox', { name: 'Task', exact: true });

test('a job goes from Admin to today, and a crossed-off job is filed under today', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 11, 3, 10, 0));
  await page.goto('/');
  await view(page, 'Admin').click();
  await expect(page.getByRole('heading', { name: 'Admin', level: 1, exact: true })).toBeVisible();

  const writing = page.getByRole('textbox', { name: 'New job', exact: true });
  await expect(writing).toHaveAttribute('placeholder', 'anything to sort out?');
  await writing.fill('renew rego');
  await writing.press('Enter');
  await writing.fill('email IRD');
  await writing.press('Enter');
  await expect(jobs(page)).toHaveCount(2);

  await page.getByRole('button', { name: 'Move renew rego to today', exact: true }).click();
  await expect(jobs(page)).toHaveCount(1);

  await page.getByRole('button', { name: 'Cross off email IRD', exact: true }).click();
  await expect(jobs(page)).toHaveCount(0);
  await expect(page.getByText('done “email IRD”', { exact: true })).toBeVisible();

  await view(page, 'Today').click();
  await expect(todayLines(page)).toHaveCount(2);
  await expect(todayLines(page).nth(0)).toHaveValue('renew rego');
  await expect(todayLines(page).nth(1)).toHaveValue('email IRD');
});

test('a Today line dragged onto the Admin tray waits in Admin', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'phone', 'mouse drag; the phone path uses the same drop code');
  await page.clock.setFixedTime(new Date(2026, 11, 3, 10, 0));
  await page.goto('/');
  await write(page, ['book WOF']);
  await mouseDrag(page, lineOf(todayLines(page).first()), page.locator('.admin-tray'));
  await expect(todayLines(page)).toHaveCount(0);
  await view(page, 'Admin').click();
  await expect(jobs(page)).toHaveCount(1);
  await expect(jobs(page).first()).toHaveValue('book WOF');
});
