import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

const noMistakes = async (page: Page) =>
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

const HERE = { latitude: 33.684, longitude: 73.048 };
const DELIVERIES = `Ayesha, 0300 1234567, Rs 2,450
https://maps.google.com/?q=33.6901,73.0412

Bilal, House 5, Street 12, D-4

Carla 33.6795, 73.0561 Rs 900`;

const paste = async (page: Page, text: string) => {
  await page.getByRole('textbox', { name: 'Paste your deliveries' }).fill(text);
  await page.getByRole('button', { name: /^Add \d+ deliver/ }).click();
};
const stops = (page: Page, count: number) =>
  expect(page.getByText(`${count} stop${count === 1 ? '' : 's'}`, { exact: true })).toBeVisible({
    timeout: 20_000,
  });

test('messages become a day, from the first door to the money at the end', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation(HERE);
  await page.goto('/');
  await noMistakes(page);
  await page.getByRole('textbox', { name: 'Paste your deliveries' }).fill(DELIVERIES);
  await expect(page.getByRole('region', { name: 'What was found' })).toContainText(
    'only an address',
  );
  await noMistakes(page);
  await paste(page, DELIVERIES);

  await expect(page.getByRole('heading', { name: 'Where do you start?' })).toBeVisible({
    timeout: 30_000,
  });
  await noMistakes(page);
  await page.getByRole('button', { name: 'Where I am now' }).click();
  await stops(page, 2);

  // Bilal has only an address. The map knows the street.
  await page.getByRole('link', { name: /^Find it/ }).click();
  await page.getByRole('button', { name: 'Street 12, near D-4' }).click();
  await noMistakes(page);
  await page.getByRole('button', { name: 'It is at the pin' }).click();
  await stops(page, 3);
  await expect(page.getByText(/^Back at about/)).toBeVisible({ timeout: 10_000 });
  await noMistakes(page);

  const goal = page.getByRole('link', { name: 'Go there with Google Maps' });
  await expect(goal).toHaveAttribute('href', /destination=33\.\d{6},73\.\d{6}$/);
  await page.getByRole('button', { name: 'Delivered' }).click();
  await stops(page, 2);
  await page.getByRole('button', { name: 'Undo' }).click();
  await stops(page, 3);
  await page.getByRole('button', { name: 'Nobody there' }).click();
  await stops(page, 2);
  for (const left of [1, 0]) {
    await page.getByRole('button', { name: 'Delivered' }).click();
    if (left) await stops(page, left);
  }
  await expect(page.getByRole('heading', { name: 'All stops are over' })).toBeVisible();
  await noMistakes(page);
  await page.getByRole('button', { name: /^Try again/ }).click();
  await stops(page, 1);
  await page.getByRole('button', { name: 'Delivered' }).click();
  await expect(page.getByText('3,350')).toBeVisible();
});

test('a day works without internet, also after the page was closed', async ({ page, context }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try a made-up day with 18 deliveries' }).click();
  await stops(page, 18);
  await page.waitForFunction(async () => {
    const kept = (await (await caches.open('rider-1')).keys()).map(({ url }) => url);
    return ['.css', '.woff2', 'index-', 'planner'].every((one) =>
      kept.some((url) => url.includes(one)),
    );
  });
  await context.setOffline(true);
  await page.reload();
  await stops(page, 18);
  await page.getByRole('button', { name: 'Delivered' }).click();
  await stops(page, 17);
  await expect(page.getByText(/^(Back at about|\d+ stops? will be late)/)).toBeVisible({
    timeout: 10_000,
  });
});

test('a promise changes the order', async ({ page }) => {
  // In the evening, the other promises of the example would be broken, too.
  await page.clock.setFixedTime(new Date(2026, 11, 30, 9));
  await page.goto('/');
  await page.getByRole('button', { name: 'Try a made-up day with 18 deliveries' }).click();
  await stops(page, 18);
  await expect(page.getByText(/^(Back at about|\d+ stops? will be late)/)).toBeVisible({
    timeout: 10_000,
  });
  const last = page
    .locator('details')
    .filter({ has: page.locator('.stone') })
    .last();
  const name = await last.locator('strong').innerText();
  await last.locator('summary').click();
  await noMistakes(page);
  await last.getByLabel('Promised by').fill('00:01');
  await expect(page.getByRole('heading', { level: 2, name })).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('Late: promised by 12:01 AM')).toBeVisible();
});

test('the map can be moved without a mouse', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try a made-up day with 18 deliveries' }).click();
  await stops(page, 18);
  await page.getByRole('link', { name: 'Change the start' }).click();
  await expect(page.getByRole('heading', { name: 'Where do you start?' })).toBeVisible();
  const map = page.getByRole('img', { name: /pin in the middle/ });
  await map.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: 'Start at the pin' }).click();
  await stops(page, 18);
});

test('says what is wrong if there is no signal at the beginning', async ({ page, context }) => {
  await page.goto('/');
  await context.setOffline(true);
  await paste(page, DELIVERIES);
  await expect(page.getByRole('alert')).toContainText('There is no internet');
  await noMistakes(page);
  await context.setOffline(false);
  await page.getByRole('button', { name: 'Load their roads' }).click();
  await expect(page.getByRole('heading', { name: 'Where do you start?' })).toBeVisible({
    timeout: 30_000,
  });
});
