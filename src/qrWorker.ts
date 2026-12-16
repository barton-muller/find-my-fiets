import { scanQr } from './qr';

// Runs the QR scan off the main thread, so a slow decode never freezes the screen or delays the photo.
self.onmessage = async (e: MessageEvent<{ bmp: ImageBitmap }>) => {
  try { (self as unknown as Worker).postMessage({ text: await scanQr(e.data.bmp) }); }
  catch (err) { (self as unknown as Worker).postMessage({ error: err instanceof Error ? err.message : String(err) }); }
  finally { e.data.bmp.close(); }
};
