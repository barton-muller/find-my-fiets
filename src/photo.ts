export interface Shot { data: string; lat?: number; lon?: number }
const MAX = 1600;

// Reads the GPS position from the camera file first: the canvas resize below drops all EXIF data.
export async function readShot(file: File): Promise<Shot> {
  const gps = await import('exifr/dist/lite.esm.mjs').then((m) => m.default.gps(file)).catch(() => undefined); // loaded on first photo
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, MAX / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Could not encode the photo'))), 'image/jpeg', 0.8));
  const data = await new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
  return { data, lat: gps?.latitude, lon: gps?.longitude };
}

export const dataToFile = async (data: string, name: string) => new File([await (await fetch(data)).blob()], name, { type: 'image/jpeg' });
