// QR detection on the full-size camera image. Android and desktop Chrome have a built-in BarcodeDetector (fast, no download).
// Elsewhere zxing-wasm is loaded on first use (about 1 MB wasm, cached after that, never part of the install).
import wasm from 'zxing-wasm/reader/zxing_reader.wasm?url';

type Detector = { detect(i: ImageBitmapSource): Promise<{ rawValue: string }[]> };
type NativeCtor = (new (o: { formats: string[] }) => Detector) & { getSupportedFormats?: () => Promise<string[]> };
const Native = (globalThis as unknown as { BarcodeDetector?: NativeCtor }).BarcodeDetector;
// Some browsers define BarcodeDetector without a backend, so ask whether it can read QR codes at all.
const nativeQr = () => Native?.getSupportedFormats?.().then((f) => f.includes('qr_code'), () => false) ?? Promise.resolve(false);

// Labels are small in a wide photo, so try the whole image first, then overlapping tiles.
function* tiles(w: number, h: number, n = 3) {
  const tw = (w / n) * 1.5, th = (h / n) * 1.5;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    yield { x: Math.max(0, Math.min(w - tw, (x + 0.5) * (w / n) - tw / 2)), y: Math.max(0, Math.min(h - th, (y + 0.5) * (h / n) - th / 2)), w: tw, h: th };
  }
}

export async function scanQr(bmp: ImageBitmap): Promise<string | undefined> {
  try {
    if (Native && (await nativeQr())) return (await new Native({ formats: ['qr_code'] }).detect(bmp))[0]?.rawValue || undefined;
    const { readBarcodes, prepareZXingModule } = await import('zxing-wasm/reader');
    await prepareZXingModule({ overrides: { locateFile: (p: string, prefix: string) => (p.endsWith('.wasm') ? wasm : prefix + p) }, fireImmediately: true });
    const opts = { formats: ['QRCode' as const], tryHarder: true, tryRotate: true, tryInvert: true, tryDownscale: true, maxNumberOfSymbols: 1 };
    const draw = (sx: number, sy: number, sw: number, sh: number, scale: number) => {
      const c = new OffscreenCanvas(Math.round(sw * scale), Math.round(sh * scale));
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height);
      return g.getImageData(0, 0, c.width, c.height);
    };
    const first = await readBarcodes(draw(0, 0, bmp.width, bmp.height, 1), opts);
    if (first[0]?.text) return first[0].text;
    for (const t of tiles(bmp.width, bmp.height)) {
      const r = await readBarcodes(draw(t.x, t.y, t.w, t.h, t.w < 1000 ? 2 : 1), opts);
      if (r[0]?.text) return r[0].text;
    }
  } catch { /* no code found, or the detector failed: leave the row empty */ }
  return undefined;
}
