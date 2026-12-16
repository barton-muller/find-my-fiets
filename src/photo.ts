let worker: Worker | undefined;
const scanInWorker = (bmp: ImageBitmap) => new Promise<string | undefined>((ok, no) => {
  worker ??= new Worker(new URL('./qrWorker.ts', import.meta.url), { type: 'module' });
  const w = worker;
  w.onmessage = (e: MessageEvent<{ text?: string; error?: string }>) => (e.data.error ? no(new Error(e.data.error)) : ok(e.data.text));
  w.onerror = (e) => no(new Error(e.message || 'scan worker failed'));
  w.postMessage({ bmp }, [bmp]); // the worker owns the bitmap from here
});

export interface Shot { photo: Blob; lat?: number; lon?: number; qr: Promise<string | undefined> } // qr rejects if the scan failed
const MAX = 1600;

// Reads GPS from the camera file first (the resize below drops all EXIF data) and scans the full-size image for a QR code.
export async function readShot(file: File): Promise<Shot> {
  const gps = await import('exifr/dist/lite.esm.mjs').then((m) => m.default.gps(file)).catch(() => undefined); // loaded on first photo
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  const photo = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Could not encode the photo'))), 'image/jpeg', 0.8));
  const qr = scanInWorker(bmp);
  return { photo, lat: gps?.latitude, lon: gps?.longitude, qr };
}
