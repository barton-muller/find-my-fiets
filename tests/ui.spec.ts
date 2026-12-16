import { expect, test, type Page } from '@playwright/test';

const GPS = 'tests/fixtures/bike-gps.jpg';
const NO_GPS = 'tests/fixtures/bike-nogps.jpg';
const QR = 'tests/fixtures/rack-qr.jpg'; // real rack label, QR text "Delft-15aL-B.43", about 40 px wide in the photo

// Map tiles come from OpenStreetMap: answer with a 1x1 PNG so the test needs no network.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const stubTiles = (page: Page) => page.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
const shoot = (page: Page, file: string) => page.locator('input[type=file]').setInputFiles(file);
const noScroll = async (page: Page) => {
  const d = await page.evaluate(() => ({ x: document.documentElement.scrollWidth - innerWidth, y: document.documentElement.scrollHeight - innerHeight, bottom: document.querySelector('.take-btn')!.getBoundingClientRect().bottom - innerHeight }));
  expect(d.x).toBeLessThanOrEqual(0);
  expect(d.y).toBeLessThanOrEqual(0);
  expect(d.bottom).toBeLessThanOrEqual(0); // the photo button is fully on screen
};

test('empty first screen: no header, no navigation, only the photo button', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Take photo' })).toBeVisible();
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /History|Settings|Sync/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Map' })).toHaveCount(0);
  await noScroll(page);
});

test('photo shows with time on top and survives reload; no Map button without GPS', async ({ page }) => {
  await page.goto('/');
  await shoot(page, NO_GPS);
  await expect(page.getByRole('img', { name: 'Photo of the bike spot' })).toBeVisible();
  await expect(page.locator('.meta')).toContainText(/\d{2}:\d{2}/);
  await expect(page.getByRole('button', { name: 'Map' })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Row or code' }).fill('B7');
  await page.reload();
  await expect(page.getByRole('img', { name: 'Photo of the bike spot' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Row or code' })).toHaveValue('B7');
  await noScroll(page);
});

test('QR code in the photo fills the row and shows the QR icon (zxing fallback)', async ({ page }) => {
  await page.addInitScript(() => { delete (window as any).BarcodeDetector; }); // force the fallback path used where there is no built-in detector
  await page.goto('/');
  await shoot(page, QR);
  await expect(page.getByRole('textbox', { name: 'Row or code' })).toHaveValue('Delft-15aL-B.43', { timeout: 30_000 });
  await expect(page.locator('.qr-ico')).toBeVisible();
  await page.getByRole('textbox', { name: 'Row or code' }).fill('mine'); // typing replaces it and drops the icon
  await expect(page.locator('.qr-ico')).toHaveCount(0);
});

test('a photo without a QR code leaves the row empty', async ({ page }) => {
  await page.goto('/');
  await shoot(page, NO_GPS);
  await expect(page.getByRole('img', { name: 'Photo of the bike spot' })).toBeVisible();
  await page.waitForTimeout(2500);
  await expect(page.getByRole('textbox', { name: 'Row or code' })).toHaveValue('');
});

test('GPS photo: coordinates on the image, Map opens a dialog with the map', async ({ page }) => {
  await stubTiles(page);
  await page.goto('/');
  await shoot(page, GPS);
  await expect(page.locator('.meta')).toContainText('52.01160, 4.35710');
  await page.getByRole('button', { name: 'Map' }).click();
  await expect(page.getByRole('img', { name: 'Map with the bike spot' })).toBeVisible();
  await expect(page.locator('.leaflet-marker-icon')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open in Google Maps' })).toHaveAttribute('href', /maps\?q=52\.011600,4\.357100/);
});

test('note opens in a dialog and is kept', async ({ page }) => {
  await page.goto('/');
  await shoot(page, NO_GPS);
  await page.getByRole('button', { name: 'Note' }).click();
  await page.getByRole('textbox', { name: 'Note' }).fill('by the pillar');
  await page.getByRole('button', { name: 'Done' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Note' }).click();
  await expect(page.getByRole('textbox', { name: 'Note' })).toHaveValue('by the pillar');
});

test('share uses the device share sheet with the photo and text', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).shared = null;
    navigator.canShare = () => true;
    navigator.share = async (d) => { (window as any).shared = { files: d.files?.length, text: d.text }; };
  });
  await page.goto('/');
  await shoot(page, GPS);
  await page.getByRole('textbox', { name: 'Row or code' }).fill('C2');
  await page.getByRole('button', { name: 'Share' }).click();
  const shared = await page.evaluate(() => (window as any).shared);
  expect(shared.files).toBe(1);
  expect(shared.text).toContain('Row C2');
  expect(shared.text).toContain('maps?q=52.011600,4.357100');
});

test('a new photo replaces the old; delete brings back the one before; one only is kept', async ({ page }) => {
  await page.goto('/');
  const img = page.getByRole('img', { name: 'Photo of the bike spot' });
  await shoot(page, NO_GPS);
  await expect(img).toBeVisible();
  await page.getByRole('textbox', { name: 'Row or code' }).fill('first');
  await shoot(page, GPS);
  await expect(page.getByRole('textbox', { name: 'Row or code' })).toHaveValue('');
  await page.getByRole('button', { name: 'Delete this photo' }).click(); // the second was a mistake
  await expect(page.getByRole('textbox', { name: 'Row or code' })).toHaveValue('first');
  await page.getByRole('button', { name: 'Delete this photo' }).click();
  await expect(page.getByText('Take a photo of where you parked your bike.')).toBeVisible(); // nothing older is kept
});

test('no scroll with a photo, on phone and desktop', async ({ page }) => {
  await page.goto('/');
  await shoot(page, GPS);
  await expect(page.getByRole('img', { name: 'Photo of the bike spot' })).toBeVisible();
  await noScroll(page);
});
