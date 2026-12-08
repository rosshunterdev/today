import { test, expect, type Page, type TestInfo } from '@playwright/test';
import { lineOf, mouseDrag, write } from './helpers';

const todayLines = (page: Page) => page.getByRole('textbox', { name: 'Task', exact: true });
const fieldLines = (page: Page, title: string) => page.getByRole('textbox', { name: `Task in ${title}`, exact: true });

// Phones show one side at a time: fields sit on the week's side.
async function toWeekSide(page: Page, testInfo: TestInfo) {
  if (testInfo.project.name === 'phone') await page.getByRole('button', { name: /^this week/ }).click();
}

async function toTodaySide(page: Page, testInfo: TestInfo) {
  if (testInfo.project.name === 'phone') await page.getByRole('button', { name: 'back to today', exact: true }).click();
}

test('a field is added, named and written in; a crossed-off line is filed under today', async ({ page }, testInfo) => {
  await page.clock.setFixedTime(new Date(2026, 11, 7, 10, 0));
  await page.goto('/');
  await toWeekSide(page, testInfo);
  await page.getByRole('button', { name: '+ field', exact: true }).click();
  const title = page.getByRole('textbox', { name: 'Field title', exact: true });
  await expect(title).toBeFocused();
  await title.fill('Support work');
  await title.press('Enter');

  const writing = page.getByRole('textbox', { name: 'New task in Support work', exact: true });
  await writing.fill('roster for Sat');
  await writing.press('Enter');
  await writing.fill('timesheet');
  await writing.press('Enter');
  await expect(fieldLines(page, 'Support work')).toHaveCount(2);

  await page.reload();
  await toWeekSide(page, testInfo);
  await expect(fieldLines(page, 'Support work')).toHaveCount(2);
  await page.screenshot({ path: `e2e/screenshots/${testInfo.project.name}-fields.png`, animations: 'disabled' });

  await page.getByRole('button', { name: 'Cross off timesheet', exact: true }).click();
  await expect(fieldLines(page, 'Support work')).toHaveCount(1);
  await expect(page.getByText('done “timesheet”', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Move roster for Sat to today', exact: true }).click();
  await expect(fieldLines(page, 'Support work')).toHaveCount(0);

  await toTodaySide(page, testInfo);
  await expect(todayLines(page)).toHaveCount(2);
  await expect(todayLines(page).nth(0)).toHaveValue('timesheet');
  await expect(todayLines(page).nth(1)).toHaveValue('roster for Sat');
});

test('a field is deleted from its menu, and undo brings it back with its lines', async ({ page }, testInfo) => {
  await page.goto('/');
  await toWeekSide(page, testInfo);
  await page.getByRole('button', { name: '+ field', exact: true }).click();
  await page.getByRole('textbox', { name: 'Field title', exact: true }).fill('Uni');
  await page.getByRole('textbox', { name: 'Field title', exact: true }).press('Enter');
  await page.getByRole('textbox', { name: 'New task in Uni', exact: true }).fill('read chapter 4');
  await page.getByRole('textbox', { name: 'New task in Uni', exact: true }).press('Enter');

  await page.getByRole('button', { name: 'Uni options', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Delete field', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Uni', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'undo', exact: true }).click();
  await expect(fieldLines(page, 'Uni')).toHaveValue('read chapter 4');
});

test('desktop: a Today line dragged into a field waits there', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'phone', 'mouse drag; phones get long-press drops onto fields in PR 3');
  await page.goto('/');
  await page.getByRole('button', { name: '+ field', exact: true }).click();
  await page.getByRole('textbox', { name: 'Field title', exact: true }).fill('Later');
  await page.getByRole('textbox', { name: 'Field title', exact: true }).press('Enter');
  await write(page, ['book WOF']);
  await mouseDrag(page, lineOf(todayLines(page).first()), page.getByRole('region', { name: 'Later', exact: true }));
  await expect(todayLines(page)).toHaveCount(0);
  await expect(fieldLines(page, 'Later')).toHaveValue('book WOF');
});
