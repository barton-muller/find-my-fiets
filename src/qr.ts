// QR detection on the full-size camera image. Android and desktop Chrome have a built-in BarcodeDetector (fast, no download).
// If it finds nothing, or does not exist (iOS, Firefox), zxing-wasm is loaded on first use (about 1 MB, cached after that, never part of the install).
import wasm from 'zxing-wasm/reader/zxing_reader.wasm?url';

type Detector = { detect(i: ImageBitmapSource): Promise<{ rawValue: string }[]> };
type NativeCtor = (new (o: { formats: string[] }) => Detector) & { getSupportedFormats?: () => Promise<string[]> };
const Native = (globalThis as unknown as { BarcodeDetector?: NativeCtor }).BarcodeDetector;

async function native(bmp: ImageBitmap): Promise<string | undefined> {
  try {
    if (!Native || !(await Native.getSupportedFormats?.())?.includes('qr_code')) return undefined;
    return (await new Native({ formats: ['qr_code'] }).detect(bmp))[0]?.rawValue || undefined;
  } catch { return undefined; }
}

// Labels are small in a wide photo, so try the whole image first, then overlapping tiles.
function* tiles(w: number, h: number, n = 3) {
  const tw = (w / n) * 1.5, th = (h / n) * 1.5;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    yield { x: Math.max(0, Math.min(w - tw, (x + 0.5) * (w / n) - tw / 2)), y: Math.max(0, Math.min(h - th, (y + 0.5) * (h / n) - th / 2)), w: tw, h: th };
  }
}

const BUDGET_MS = 2500;

async function zxing(bmp: ImageBitmap): Promise<string | undefined> {
  const { readBarcodes, prepareZXingModule } = await import('zxing-wasm/reader');
  await prepareZXingModule({ overrides: { locateFile: (p: string, prefix: string) => (p.endsWith('.wasm') ? wasm : prefix + p) }, fireImmediately: true });
  const opts = { formats: ['QRCode' as const], tryHarder: true, tryRotate: true, tryInvert: true, tryDownscale: true, maxNumberOfSymbols: 1 };
  const draw = (sx: number, sy: number, sw: number, sh: number, scale: number) => {
    const c = new OffscreenCanvas(Math.round(sw * scale), Math.round(sh * scale));
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return g.getImageData(0, 0, c.width, c.height);
  };
  // Keep the work bounded on a 12 MP camera file: the whole image at most 2000 px, each tile 1200 px (2x for small images).
  const first = await readBarcodes(draw(0, 0, bmp.width, bmp.height, Math.min(1, 2000 / Math.max(bmp.width, bmp.height))), opts);
  if (first[0]?.text) return first[0].text;
  // Tiles are the slow part when there is no code (up to 9 more passes): skip the inverted and rotated searches there and stop after a time budget.
  const quick = { ...opts, tryInvert: false, tryRotate: false };
  const stop = performance.now() + BUDGET_MS;
  for (const t of tiles(bmp.width, bmp.height)) {
    if (performance.now() > stop) break;
    const r = await readBarcodes(draw(t.x, t.y, t.w, t.h, Math.min(2, 1200 / t.w)), quick);
    if (r[0]?.text) return r[0].text;
  }
  return undefined;
}

// Resolves to the text, or undefined when there is no code. Rejects when the scan itself failed, so the app can say so.
export async function scanQr(bmp: ImageBitmap): Promise<string | undefined> {
  return (await native(bmp)) ?? (await zxing(bmp));
}
