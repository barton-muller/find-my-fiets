// Model and sync checks against an in-memory git host. No browser, no network.
import { memoryStore, storeFromUrl } from 'git-as-backend/store';
import { fakes } from 'git-as-backend/testing';
import { FILE, emptyState, fromFiles, mergeFile, mergeState, toFiles } from '../src/model.ts';
import { sampleState } from '../src/sample.ts';
import { coords, hasGps, latest, mapsUrl, shareText } from '../src/spot.ts';
import { syncState } from '../src/syncCore.ts';

let failed = 0;
const check = (name, ok) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (!ok) failed++; };

const task = (id, text, updatedAt, extra = {}) => ({ id, at: updatedAt, row: text, note: '', updatedAt, ...extra });

// files: samples stay on the device, round trip is lossless
{
  const s = sampleState();
  s.spots.real = task('real', 'real', 5);
  const files = toFiles(s);
  const back = fromFiles(files);
  check('sample records are not written', !JSON.stringify(files).includes('"sample"') && Object.keys(back.spots).join() === 'real');
  check('files round trip', JSON.stringify(fromFiles(toFiles(back))) === JSON.stringify(back));
}

// merge: newest wins, a delete beats an older edit, a newer edit beats a delete
{
  const a = emptyState(); a.spots.x = task('x', 'old', 1);
  const b = emptyState(); b.spots.x = task('x', 'new', 2);
  check('newest updatedAt wins', mergeState(a, b).spots.x.row === 'new');
  const del = emptyState(); del.spots.x = task('x', 'old', 3, { deleted: true });
  check('newer delete wins', mergeState(b, del).spots.x.deleted === true);
  const re = emptyState(); re.spots.x = task('x', 'back', 4);
  check('newer edit beats delete', mergeState(del, re).spots.x.deleted !== true);
  check('other files use the default text rule', mergeFile('README.md', undefined, 'a', undefined) === 'a' && mergeFile('README.md', 'a', 'a', 'b') === 'b');
}

// sync: two devices through one store
{
  const store = memoryStore();
  const A = emptyState(); A.spots.a = task('a', 'from A', 10);
  const sa = { ...A, ...{} };
  const ra = await syncState(store, { ...sa }, null);
  check('first sync writes the data files and the README', Object.keys(store.files).sort().join() === ['README.md', ...['photos', 'spots'].map(FILE)].sort().join());
  const B = emptyState(); B.spots.b = task('b', 'from B', 11);
  const rb = await syncState(store, B, null);
  check('device B receives A and keeps its own', rb.state.spots.a?.row === 'from A' && rb.state.spots.b?.row === 'from B');
  const ra2 = await syncState(store, ra.state, ra.base);
  check('device A receives B', ra2.state.spots.b?.row === 'from B');
  const gone = { ...rb.state, spots: { ...rb.state.spots, a: { ...rb.state.spots.a, deleted: true, updatedAt: 20 } } };
  const rb2 = await syncState(store, gone, rb.base);
  const ra3 = await syncState(store, ra2.state, ra2.base);
  check('a delete on B reaches A as a tombstone', ra3.state.spots.a?.deleted === true && rb2.pushed >= 1);
  const again = await syncState(store, ra3.state, ra3.base);
  check('syncing again changes nothing', again.pushed === 0);
}

// photos sit in their own file, so the spots file stays small
{
  const store = memoryStore();
  const A = emptyState(); A.spots.a = task('a', '12', 10, { lat: 52.0, lon: 4.35 }); A.photos.a = { id: 'a', data: 'data:image/jpeg;base64,AAAA', updatedAt: 10 };
  const r = await syncState(store, A, null);
  check('photo is stored apart from the spot', !store.files['spots.json'].includes('base64') && store.files['photos.json'].includes('base64'));
  const B = await syncState(memoryStore(), emptyState(), null);
  check('empty install has no sample data', Object.keys(sampleState().spots).length === 0 && r.pushed >= 1 && Object.keys(B.state.spots).length === 0);
}

// share message and map link
{
  const s = { id: 'x', at: Date.UTC(2026, 11, 15, 9, 30), row: ' B7 ', note: 'by the pillar', updatedAt: 1, lat: 52.0116, lon: 4.3571 };
  const t = shareText(s, 'en-GB');
  check('share text has row, note, maps link and coords', t.includes('Row B7') && t.includes('by the pillar') && t.includes('https://www.google.com/maps?q=52.011600,4.357100') && t.includes(coords(s)));
  check('share text without GPS has no link', !shareText({ ...s, lat: undefined, lon: undefined }, 'en-GB').includes('google'));
  check('gps check rejects missing and out of range', hasGps(s) && !hasGps({ lat: 1 }) && !hasGps({ lat: 91, lon: 0 }));
  check('latest ignores deleted', latest([{ ...s, id: 'new', at: 5, deleted: true }, { ...s, id: 'old', at: 1 }]).id === 'old' && mapsUrl({ lat: 1, lon: 2 }).endsWith('1.000000,2.000000'));
}

// the same scenario through each real host adapter, against the library's fake servers
for (const [host, make, url] of [['github', () => fakes.github(), 'https://github.com/me/data'], ['gitlab', () => fakes.gitlab(), 'https://git.example.org/me/data'], ['forgejo', () => fakes.forgejo(), 'https://git.example.org/me/data']]) {
  try {
    const server = make();
    server.seed({ 'README.md': 'main' });
    const open = () => storeFromUrl(url, { token: 'tok', branch: 'main', folder: 'waar-is-mijn-fiets', fetch: server.fetch });
    const A = emptyState(); A.spots.a = task('a', 'from A', 10);
    const ra = await syncState(await open(), A, null);
    const B = emptyState(); B.spots.b = task('b', 'from B', 11);
    const rb = await syncState(await open(), B, null);
    const ra2 = await syncState(await open(), ra.state, ra.base);
    const written = Object.keys(server.files('main')).filter((p) => p.startsWith('waar-is-mijn-fiets/')).sort().join();
    check(`${host}: two devices converge, files sit in the app folder`, rb.state.spots.a && ra2.state.spots.b && written === 'waar-is-mijn-fiets/README.md,waar-is-mijn-fiets/photos.json,waar-is-mijn-fiets/spots.json');
  } catch (e) { check(`${host}: ${e.message}`, false); }
}

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
