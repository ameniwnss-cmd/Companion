import { Page, expect, test } from '@playwright/test';

async function signUp(page: Page, name: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: "I'm new here" }).click();
  await page.getByLabel('Your name').fill(name);
  await page.getByLabel('Email').fill(`${name.toLowerCase()}-${Date.now()}@example.com`);
  await page.getByLabel('Password', { exact: true }).fill('orbit-lamp-42');
  await page.getByLabel('Repeat password').fill('orbit-lamp-42');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('link', { name: 'Account' })).toBeVisible();
}

test('a spoken request becomes a confirmed reminder in the quest log', async ({ page }) => {
  await signUp(page, 'Ada');
  await expect(page.getByTestId('hint')).toHaveText(/Hold the button/);

  await page.getByRole('button', { name: /hold to talk/i }).hover();
  await page.mouse.down();
  await page.waitForTimeout(1500);
  await page.mouse.up();

  await expect(page.getByTestId('caption-you')).toContainText('Remind me to stretch');
  const card = page.getByTestId('pending-action');
  await expect(card).toContainText('New reminder');
  await expect(card).toContainText('a reminder to stretch, tomorrow at 9 AM');

  await card.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByTestId('saved')).toContainText('Saved');
  await expect(card).toBeHidden();

  await page.getByRole('link', { name: 'Quest log', exact: true }).click();
  await expect(page.getByTestId('reminder')).toContainText('stretch');
});

test('a quest added by hand pays Sparks once it is finished', async ({ page }) => {
  await signUp(page, 'Grace');
  await page.getByRole('link', { name: 'Quest log', exact: true }).click();
  await page.getByRole('button', { name: 'New quest' }).click();
  await page.getByLabel('Quest', { exact: true }).fill('Stretch for ten minutes');
  await page.getByRole('button', { name: 'Add quest' }).click();

  await expect(page.getByTestId('sparks')).toContainText('0 Sparks');
  await page.getByRole('checkbox', { name: 'Stretch for ten minutes' }).check();
  await expect(page.getByTestId('sparks')).toContainText('2 Sparks');

  await page.getByRole('checkbox', { name: 'Stretch for ten minutes' }).uncheck();
  await page.getByRole('checkbox', { name: 'Stretch for ten minutes' }).check();
  await expect(page.getByTestId('sparks')).toContainText('2 Sparks');

  await page.reload();
  await expect(page.getByTestId('task')).toContainText('Stretch for ten minutes');
  await expect(page.getByTestId('sparks')).toContainText('2 Sparks');
});

test('signing out closes the room to visitors', async ({ page }) => {
  await signUp(page, 'Linus');

  await page.getByRole('link', { name: 'Account' }).click();
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/welcome$/);

  await page.goto('/diary');
  await expect(page).toHaveURL(/\/welcome\?returnUrl=%2Fdiary$/);
});
