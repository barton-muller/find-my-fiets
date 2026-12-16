// Pure checks (spots, share text, delete and rotate rules). No browser, no network.
import { coords, hasGps, mapsUrl, remove, shareText, take, withLocation, withScan } from '../src/spot.ts';

let failed = 0;
const check = (name, ok) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`); if (!ok) failed++; };
const spot = (at, extra = {}) => ({ at, row: '', qr: false, photo: {}, ...extra });

// keep one previous photo
{
  let s = take({}, spot(1));
  check('first photo is current, nothing before it', s.cur.at === 1 && !s.prev);
  s = take(s, spot(2));
  check('next photo becomes current, the old one is kept as previous', s.cur.at === 2 && s.prev.at === 1);
  s = take(s, spot(3));
  check('only one previous photo is kept', s.cur.at === 3 && s.prev.at === 2);
  s = remove(s);
  check('delete brings the previous photo back', s.cur.at === 2 && !s.prev);
  s = remove(s);
  check('deleting again leaves an empty screen', !s.cur && !s.prev);
}

// QR result fills the row only while empty and only for the photo it was scanned from
{
  const s = take({}, spot(5));
  check('scan fills an empty row and marks it as from a QR code', withScan(s, 5, 'Delft-15aL-B.43').cur.row === 'Delft-15aL-B.43' && withScan(s, 5, 'x').cur.qr === true);
  check('scan does not overwrite typed text', withScan(take({}, spot(5, { row: 'A1' })), 5, 'x').cur.row === 'A1');
  check('scan of an older photo is ignored', withScan(take(s, spot(6)), 5, 'x').cur.row === '');
}

// the phone's position fills a photo without GPS, never replaces one with GPS, and only for its own photo
{
  const s = take({}, spot(7));
  const r = withLocation(s, 7, { lat: 52.01, lon: 4.35 });
  check('phone position fills a photo without GPS', r.cur.lat === 52.01 && r.cur.lon === 4.35);
  check('phone position never replaces the photo\'s own GPS', withLocation(take({}, spot(7, { lat: 1, lon: 2 })), 7, { lat: 9, lon: 9 }).cur.lat === 1);
  check('phone position for an older photo is ignored', withLocation(take(s, spot(8)), 7, { lat: 9, lon: 9 }).cur.lat === undefined);
}

// share message and map link
{
  const s = spot(Date.UTC(2026, 11, 15, 9, 30), { row: ' B7, by the pillar ', lat: 52.0116, lon: 4.3571 });
  const t = shareText(s, 'en-GB');
  check('share text has the row text, maps link and coords', t.startsWith('B7, by the pillar\n') && t.includes('https://www.google.com/maps?q=52.011600,4.357100') && t.includes(coords(s)));
  check('share text without GPS has no link', !shareText({ ...s, lat: undefined, lon: undefined }, 'en-GB').includes('google'));
  check('gps check rejects missing and out of range', hasGps(s) && !hasGps({ lat: 1 }) && !hasGps({ lat: 91, lon: 0 }));
  check('maps link has six decimals', mapsUrl({ lat: 1, lon: 2 }).endsWith('1.000000,2.000000'));
}

console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
