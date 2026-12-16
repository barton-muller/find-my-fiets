// Timing page for the photo pipeline on a real phone (not part of the app): one line per step, each step on its own.
const out = document.getElementById('out')!;
const log = (s: string) => { out.textContent += `${s}\n`; };
const now = () => performance.now();

async function step<T>(name: string, fn: () => Promise<T>): Promise<T | undefined> {
  const t = now();
  try { const r = await fn(); log(`${name}: ${Math.round(now() - t)} ms`); return r; }
  catch (e) { log(`${name}: FAILED after ${Math.round(now() - t)} ms (${e instanceof Error ? e.message : e})`); return undefined; }
}

async function run(file: File) {
  out.textContent = `${file.name || 'photo'}: ${(file.size / 1e6).toFixed(1)} MB, ${file.type}\n${navigator.userAgent}\n\n`;
  const t0 = now();
  await step('1 read the file bytes', () => file.arrayBuffer());
  await step('2 read GPS (exifr)', async () => (await import('exifr/dist/lite.esm.mjs')).default.gps(file));
  await step('3 decode shrunk to 1600 wide (createImageBitmap resizeWidth)', async () => (await createImageBitmap(file, { imageOrientation: 'from-image', resizeWidth: 1600, resizeQuality: 'medium' })).close());
  await step('4 decode through <img> and draw at 1600 wide', async () => {
    const url = URL.createObjectURL(file);
    const img = new Image(); img.src = url; await img.decode();
    const k = 1600 / Math.max(img.naturalWidth, img.naturalHeight);
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    log(`   image is ${img.naturalWidth} x ${img.naturalHeight}`);
  });
  const c = document.createElement('canvas'); c.width = 1600; c.height = 1200;
  c.getContext('2d')!.fillRect(0, 0, 1600, 1200);
  await step('5 encode a 1600 px JPEG', () => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('no blob'))), 'image/jpeg', 0.8)));
  await step('6 decode at full size (createImageBitmap)', async () => (await createImageBitmap(file, { imageOrientation: 'from-image' })).close());
  log(`\ntotal ${Math.round(now() - t0)} ms`);
}

for (const id of ['pick', 'cam']) {
  document.getElementById(id)!.addEventListener('change', (e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) void run(f); });
}
