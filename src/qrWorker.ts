import { scanQr } from './qr';

// Runs the QR scan off the main thread, so a slow decode never freezes the screen or delays the photo.
// It decodes its own copy of the camera file, at most 2400 px wide: enough for a rack label, much cheaper than 50 MP.
const SCAN_WIDTH = 2400;
const BIG = 1_200_000;

self.onmessage = async (e: MessageEvent<{ file: File }>) => {
  const post = (m: { text?: string; error?: string }) => (self as unknown as Worker).postMessage(m);
  let bmp: ImageBitmap | undefined;
  try {
    const f = e.data.file;
    bmp = await createImageBitmap(f, f.size > BIG ? { imageOrientation: 'from-image', resizeWidth: SCAN_WIDTH, resizeQuality: 'medium' } : { imageOrientation: 'from-image' });
    post({ text: await scanQr(bmp) });
  } catch (err) { post({ error: err instanceof Error ? err.message : String(err) }); }
  finally { bmp?.close(); }
};
