import { expect, test, type Page } from '@playwright/test';

const GPS = 'tests/fixtures/bike-gps.jpg';
const NO_GPS = 'tests/fixtures/bike-nogps.jpg';
const QR = 'tests/fixtures/rack-qr.jpg'; // real rack label, QR text "Delft-15aL-B.43", about 40 px wide in the photo

// Map tiles come from OpenStreetMap: answer with a 1x1 PNG so the test needs no network.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const stubTiles = (page: Page) => page.route('https://tile.openstreetmap.org/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
const shoot = (page: Page, file: string) => page.locator('input[type=file]').setInputFiles(file);
// Through the photo button, like a person: the phone's position is requested at the tap.
const tapShoot = async (page: Page, file: string) => {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Take photo' }).click()]);
  await chooser.setFiles(file);
};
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
  await noScroll(page);
});

test('photo shows with time on top and survives reload; Map is faded out without GPS', async ({ page }) => {
  await page.goto('/');
  await shoot(page, NO_GPS);
  await expect(page.getByRole('img', { name: 'Photo of the bike spot' })).toBeVisible();
  await expect(page.locator('.meta')).toContainText(/\d{2}:\d{2}/);
  await expect(page.getByRole('button', { name: 'Map' })).toBeDisabled();
  await page.getByRole('textbox', { name: 'Row or note' }).fill('B7');
  await page.reload();
  await expect(page.getByRole('img', { name: 'Photo of the bike spot' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Row or note' })).toHaveValue('B7');
  await noScroll(page);
});

test('QR code in the photo fills the row and shows the QR icon (zxing fallback)', async ({ page }) => {
  await page.addInitScript(() => { delete (window as any).BarcodeDetector; }); // force the fallback path used where there is no built-in detector
  await page.goto('/');
  await shoot(page, QR);
  await expect(page.getByRole('textbox', { name: 'Row or note' })).toHaveValue('Delft-15aL-B.43', { timeout: 30_000 });
  await expect(page.locator('.qr-ico')).toBeVisible();
  await page.getByRole('textbox', { name: 'Row or note' }).fill('mine'); // typing replaces it and drops the icon
  await expect(page.locator('.qr-ico')).toHaveCount(0);
});

test('QR of a web address in a big camera-size photo, with the built-in detector present but finding nothing', async ({ page }) => {
  await page.addInitScript(() => { (window as any).BarcodeDetector = class { static getSupportedFormats = async () => ['qr_code']; detect = async () => []; }; });
  await page.goto('/');
  await shoot(page, 'tests/fixtures/qr-website-big.jpg');
  await expect(page.getByRole('textbox', { name: 'Row or note' })).toHaveValue('https://example.com/find-my-fiets', { timeout: 30_000 });
});

test('a photo without a QR code leaves the row empty and says so', async ({ page }) => {
  await page.goto('/');
  await shoot(page, NO_GPS);
  await expect(page.getByRole('img', { name: 'Photo of the bike spot' })).toBeVisible();
  await expect(page.getByText(/QR none\. Camera (\?|[\d.]+ s)\. Photo [\d.]+ s, saved [\d.]+ s, scan [\d.]+ s\. GPS [\w ()]+\. Build \w+/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('textbox', { name: 'Row or note' })).toHaveValue('');
});

test('GPS photo: Map opens a dialog with the map and a full-width Google Maps button', async ({ page }) => {
  await stubTiles(page);
  await page.goto('/');
  await shoot(page, GPS);
  await expect(page.locator('.meta')).not.toContainText('52.0'); // time only, no coordinates
  await page.getByRole('button', { name: 'Map' }).click();
  await expect(page.getByRole('img', { name: 'Map with the bike spot' })).toBeVisible();
  await expect(page.locator('.leaflet-marker-icon')).toBeVisible();
  const link = page.getByRole('link', { name: 'Open in Google Maps' });
  await expect(link).toHaveAttribute('href', /maps\?q=52\.011600,4\.357100/);
  const [l, m] = await Promise.all([link.boundingBox(), page.locator('.map').boundingBox()]);
  expect(Math.abs(l!.width - m!.width)).toBeLessThan(2); // same width as the map
  expect(l!.y).toBeGreaterThan(m!.y + m!.height - 1); // under it
});

test.describe('GPS from the phone when the photo has none', () => {
  test.use({ geolocation: { latitude: 52.0116, longitude: 4.3571 }, permissions: ['geolocation'] });
  test('photo without GPS gets the phone position, Map opens', async ({ page }) => {
    await stubTiles(page);
    await page.goto('/');
    await tapShoot(page, NO_GPS);
    await expect(page.getByRole('button', { name: 'Map' })).toBeEnabled({ timeout: 10_000 });
    await expect(page.getByText(/GPS phone/)).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Map' }).click();
    await expect(page.getByRole('link', { name: 'Open in Google Maps' })).toHaveAttribute('href', /maps\?q=52\.011600,4\.357100/);
  });
  test('a photo that has GPS keeps its own position', async ({ page }) => {
    await page.goto('/');
    await tapShoot(page, GPS);
    await expect(page.getByText(/GPS photo/)).toBeVisible({ timeout: 30_000 });
  });
});

test('no permission and no GPS in the photo: Map stays faded', async ({ page }) => {
  await page.goto('/');
  await shoot(page, NO_GPS);
  await expect(page.getByText(/GPS none/)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Map' })).toBeDisabled();
});

test('share uses the device share sheet with the photo and text', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).shared = null;
    navigator.canShare = () => true;
    navigator.share = async (d) => { (window as any).shared = { files: d.files?.length, text: d.text }; };
  });
  await page.goto('/');
  await shoot(page, GPS);
  await page.getByRole('textbox', { name: 'Row or note' }).fill('C2');
  await page.getByRole('button', { name: 'Share' }).click();
  const shared = await page.evaluate(() => (window as any).shared);
  expect(shared.files).toBe(1);
  expect(shared.text).toContain('C2\nParked');
  expect(shared.text).toContain('maps?q=52.011600,4.357100');
});

test('in the Android app, Share calls the native bridge with the text and the photo', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).shared = null;
    (window as any).AndroidShare = { share: (text: string, b64: string) => { (window as any).shared = { text, bytes: atob(b64).length, head: atob(b64).slice(0, 2).charCodeAt(0) }; } };
  });
  await page.goto('/');
  await shoot(page, GPS);
  await page.getByRole('textbox', { name: 'Row or note' }).fill('D4');
  await page.getByRole('button', { name: 'Share' }).click();
  await expect.poll(() => page.evaluate(() => (window as any).shared)).toBeTruthy();
  const shared = await page.evaluate(() => (window as any).shared);
  expect(shared.text).toContain('D4\nParked');
  expect(shared.bytes).toBeGreaterThan(1000);
  expect(shared.head).toBe(0xff); // a JPEG
});

test('a new photo replaces the old; delete brings back the one before; one only is kept', async ({ page }) => {
  await page.goto('/');
  const img = page.getByRole('img', { name: 'Photo of the bike spot' });
  await shoot(page, NO_GPS);
  await expect(img).toBeVisible();
  await page.getByRole('textbox', { name: 'Row or note' }).fill('first');
  await shoot(page, GPS);
  await expect(page.getByRole('textbox', { name: 'Row or note' })).toHaveValue('');
  await page.getByRole('button', { name: 'Delete this photo' }).click(); // the second was a mistake
  await expect(page.getByRole('textbox', { name: 'Row or note' })).toHaveValue('first');
  await page.getByRole('button', { name: 'Delete this photo' }).click();
  await expect(page.getByText('Take a photo of where you parked your bike.')).toBeVisible(); // nothing older is kept
});

test('both stored photos survive a reload, and only they are kept', async ({ page }) => {
  await page.goto('/');
  const map = page.getByRole('button', { name: 'Map' });
  await shoot(page, NO_GPS);
  await expect(map).toBeDisabled(); // the photo has arrived (no GPS)
  await page.getByRole('textbox', { name: 'Row or note' }).fill('first');
  await shoot(page, GPS);
  await expect(map).toBeEnabled(); // the second one has arrived
  await page.getByRole('textbox', { name: 'Row or note' }).fill('second');
  await shoot(page, NO_GPS);
  await expect(map).toBeDisabled();
  await expect(page.getByRole('textbox', { name: 'Row or note' })).toHaveValue('');
  await expect(page.getByText(/saved [\d.]+ s/)).toBeVisible(); // written to the device
  await page.reload();
  await page.getByRole('button', { name: 'Delete this photo' }).click(); // newest was a mistake
  await expect(page.getByRole('textbox', { name: 'Row or note' })).toHaveValue('second');
  await expect(map).toBeEnabled();
  await expect(page.getByRole('img', { name: 'Photo of the bike spot' })).toBeVisible();
  await page.getByRole('button', { name: 'Delete this photo' }).click(); // nothing older than 'second' is kept
  await expect(page.getByText('Take a photo of where you parked your bike.')).toBeVisible();
});

test('no scroll with a photo, on phone and desktop', async ({ page }) => {
  await page.goto('/');
  await shoot(page, GPS);
  await expect(page.getByRole('img', { name: 'Photo of the bike spot' })).toBeVisible();
  await noScroll(page);
});
