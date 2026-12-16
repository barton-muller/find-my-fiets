// The phone's current position, or undefined (no permission, no signal, no support). Start it when the photo button is tapped so the
// fix is ready by the time the camera app returns.
// Why the last request found nothing, shown in the status line: denied (permission off), unavailable (no location service, e.g. Brave desktop without Google location), timeout.
export let gpsWhy = '';
export const currentPosition = () => new Promise<{ lat: number; lon: number } | undefined>((ok) => {
  gpsWhy = '';
  if (!navigator.geolocation) { gpsWhy = 'not supported'; return ok(undefined); }
  navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lon: p.coords.longitude }), (e) => { gpsWhy = ['', 'denied', 'unavailable', 'timeout'][e.code] || 'error'; ok(undefined); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
});

let worker: Worker | undefined;
const scanInWorker = (file: File) => new Promise<string | undefined>((ok, no) => {
  worker ??= new Worker(new URL('./qrWorker.ts', import.meta.url), { type: 'module' });
  const w = worker;
  const done = () => { w.terminate(); if (worker === w) worker = undefined; }; // frees the decoder's memory between photos
  w.onmessage = (e: MessageEvent<{ text?: string; error?: string }>) => { done(); if (e.data.error) no(new Error(e.data.error)); else ok(e.data.text); };
  w.onerror = (e) => { done(); no(new Error(e.message || 'scan worker failed')); };
  w.postMessage({ file });
});

export interface Shot { photo: Blob; lat?: number; lon?: number; qr: Promise<string | undefined> } // qr rejects if the scan failed
const MAX = 1600;

// Camera files can be 12 to 50 MP. Decoding one at full size can take seconds on a phone, so big files are decoded already
// shrunk (the decoder can skip most of the work) to this width. Small files are decoded as they are, never enlarged.
const BIG = 1_200_000;
const decode = (file: Blob, width: number) =>
  createImageBitmap(file, file.size > BIG ? { imageOrientation: 'from-image', resizeWidth: width, resizeQuality: 'medium' } : { imageOrientation: 'from-image' });

// Reads GPS from the camera file (the resize drops all EXIF data) and decodes a preview at the same time. The QR scan gets the file
// itself and decodes its own, larger copy in the worker, so the photo never waits for it.
export async function readShot(file: File): Promise<Shot> {
  const gps = import('exifr/dist/lite.esm.mjs').then((m) => m.default.gps(file)).catch(() => undefined); // loaded on first photo
  const [bmp, pos] = await Promise.all([decode(file, MAX), gps]);
  const k = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const photo = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Could not encode the photo'))), 'image/jpeg', 0.8));
  return { photo, lat: pos?.latitude, lon: pos?.longitude, qr: scanInWorker(file) };
}
