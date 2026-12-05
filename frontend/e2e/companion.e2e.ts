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

test('finished quests open a level, and the milestones reach the diary', async ({ page }) => {
  await signUp(page, 'Katherine');
  await page.getByRole('link', { name: 'Play', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Unlock for 4 Sparks' })).toBeDisabled();

  await page.getByRole('link', { name: 'Quest log', exact: true }).click();
  for (const title of ['Water the plants', 'Read a page']) {
    await page.getByRole('button', { name: 'New quest' }).click();
    await page.getByLabel('Quest', { exact: true }).fill(title);
    await page.getByRole('button', { name: 'Add quest' }).click();
    await page.getByRole('checkbox', { name: title }).check();
  }
  await expect(page.getByTestId('sparks')).toContainText('4 Sparks');

  await page.getByRole('link', { name: 'Play', exact: true }).click();
  await page.getByRole('button', { name: 'Unlock for 4 Sparks' }).click();
  await page.getByRole('button', { name: 'Unlock', exact: true }).click();
  await expect(page.getByTestId('sparks')).toContainText('0 Sparks');

  await page.locator('app-level-card').nth(1).getByRole('link', { name: 'Play' }).click();
  await expect(page.getByRole('img', { name: 'Game: Firefly Hollow' })).toBeVisible();
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(500);
  await page.keyboard.up('ArrowRight');
  await page.keyboard.down('KeyT');
  await page.waitForTimeout(1500);
  await page.keyboard.up('KeyT');
  await expect(page.getByTestId('caption-you')).toContainText('Remind me to stretch');
  await page.getByTestId('pending-action').getByRole('button', { name: 'Cancel' }).click();

  await page.keyboard.press('KeyP');
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();

  await page.getByRole('link', { name: 'Levels' }).click();
  await page.getByRole('button', { name: 'Leave' }).click();
  await expect(page).toHaveURL(/\/play$/);

  await page.goto('/play/3');
  await expect(page).toHaveURL(/\/play$/);

  await page.evaluate(async () => {
    await fetch('http://localhost:8100/api/play/levels/1/finish', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ time_ms: 41300, stars: 2, score: 900, golden: false }),
    });
  });
  await page.getByRole('link', { name: 'Diary', exact: true }).click();
  await expect(page.locator('app-milestone-card')).toContainText([
    'Cleared Mossy Path',
    'Unlocked Firefly Hollow',
  ]);
});

test('something timed interrupts the game and can be delayed', async ({ page }) => {
  await signUp(page, 'Barbara');
  await page.getByRole('link', { name: 'Account' }).click();
  await page.getByLabel('From').fill('00:00');
  await page.getByLabel('Until').fill('00:01');
  await page.getByRole('button', { name: 'Save quiet hours' }).click();
  await expect(page.getByText('Quiet hours saved.')).toBeVisible();

  await page.getByRole('link', { name: 'Play', exact: true }).click();
  await page.locator('app-level-card').first().getByRole('link', { name: 'Play' }).click();
  await expect(page.getByRole('img', { name: /^Game:/ })).toBeVisible();
  await page.evaluate(async () => {
    await fetch('http://localhost:8100/api/tasks', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Call mum',
        due_at: new Date(Date.now() + 2000).toISOString(),
      }),
    });
  });
  await page.waitForTimeout(2500);
  await page.keyboard.press('KeyP');

  await expect(page.getByRole('heading', { name: "It's time" })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('app-due-card')).toContainText('Call mum');
  await page.getByRole('button', { name: '5 min', exact: true }).click();
  await expect(page.getByText("I'll ask again in 5 minutes.")).toBeVisible();
});
