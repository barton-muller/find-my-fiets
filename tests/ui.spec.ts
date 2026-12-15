import { expect, test, type Page } from '@playwright/test';

const GPS = 'tests/fixtures/bike-gps.jpg';
const NO_GPS = 'tests/fixtures/bike-nogps.jpg';

// Map tiles come from OpenStreetMap: answer with a 1x1 PNG so the test needs no network.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const stubTiles = (page: Page) => page.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
const shoot = (page: Page, file: string) => page.locator('input[type=file]').setInputFiles(file);

test('empty first screen has only the photo button', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('No bike spot yet')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Take photo' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'GPS' })).toHaveCount(0);
});

test('photo without GPS: shown until the next one, no GPS button, row saved', async ({ page }) => {
  await page.goto('/');
  await shoot(page, NO_GPS);
  const img = page.getByRole('img', { name: 'Photo of the bike spot' });
  await expect(img).toBeVisible();
  await expect(page.getByRole('button', { name: 'GPS' })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Row or code' }).fill('B7');
  await page.getByRole('textbox', { name: 'Note' }).fill('by the pillar');
  await page.getByRole('textbox', { name: 'Note' }).blur();
  await page.reload();
  await expect(img).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Row or code' })).toHaveValue('B7');
  const first = await img.getAttribute('src');
  await shoot(page, GPS);
  await expect(img).not.toHaveAttribute('src', first!); // the newest photo replaces it
});

test('photo with GPS: GPS button opens the map', async ({ page }) => {
  await stubTiles(page);
  await page.goto('/');
  await shoot(page, GPS);
  await page.getByRole('button', { name: 'GPS' }).click();
  await expect(page.getByRole('img', { name: 'Map with the bike spot' })).toBeVisible();
  await expect(page.locator('.leaflet-marker-icon')).toBeVisible();
  await expect(page.getByText('52.01160, 4.35710')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open in Google Maps' })).toHaveAttribute('href', /maps\?q=52\.011600,4\.357100/);
});

test('share falls back to copying the message', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await page.addInitScript(() => { Object.defineProperty(navigator, 'share', { value: undefined }); });
  await page.goto('/');
  await shoot(page, GPS);
  await page.getByRole('textbox', { name: 'Row or code' }).fill('C2');
  await page.getByRole('textbox', { name: 'Row or code' }).blur();
  await page.getByRole('button', { name: 'Share' }).click();
  await expect(page.getByRole('status')).toContainText('Copied');
});

test('history lists photos and opens one; delete removes it', async ({ page }) => {
  await page.goto('/');
  await shoot(page, NO_GPS);
  await expect(page.getByRole('img', { name: 'Photo of the bike spot' })).toBeVisible();
  await shoot(page, GPS);
  await page.getByRole('button', { name: 'History' }).first().click();
  await expect(page.locator('.item')).toHaveCount(2);
  await page.locator('.item').last().click();
  await expect(page.getByRole('button', { name: 'Back to the latest' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete this spot' }).click();
  await page.getByRole('button', { name: 'History' }).first().click();
  await expect(page.locator('.item')).toHaveCount(1);
});

test('no layout overflow', async ({ page }) => {
  await page.goto('/');
  await shoot(page, GPS);
  await expect(page.getByRole('img', { name: 'Photo of the bike spot' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
