import { useEffect, useMemo, useRef, useState } from 'react';
import { BRAND } from './brand';
import { Dialog } from './Dialog';
import { icon } from './icons';
import { MapView } from './MapView';
import { currentPosition, gpsWhy, readShot } from './photo';
import { hasGps, mapsUrl, shareText, when } from './spot';
import { Ico } from './ui';
import { useSpots } from './useSpots';

// One screen, no scrolling: the photo with the time and the row field over it, a row of small buttons, and the photo button at the bottom.
// When the photo button was tapped, kept in sessionStorage because Chrome may reload the page while the camera app is open.
const TAP = 'findmyfiets-tap';
const tapped = () => { try { sessionStorage.setItem(TAP, String(Date.now())); } catch { /* optional */ } };
const sinceTap = (): { secs: string; reloaded: boolean } | undefined => {
  try {
    const t = Number(sessionStorage.getItem(TAP));
    return t ? { secs: ((Date.now() - t) / 1000).toFixed(1), reloaded: performance.timeOrigin > t } : undefined;
  } catch { return undefined; }
};

const toBase64 = (b: Blob) => new Promise<string>((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(String(r.result).split(',')[1] ?? '');
  r.onerror = () => no(r.error);
  r.readAsDataURL(b);
});

export function App() {
  const { ready, state, add, del, edit, scanned, located } = useSpots();
  const fix = useRef<ReturnType<typeof currentPosition> | null>(null); // the phone's position from when the photo button was tapped
  const file = useRef<HTMLInputElement>(null);
  const [map, setMap] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scan, setScan] = useState('');
  const [msg, setMsg] = useState('');
  const spot = state.cur;
  const url = useMemo(() => (spot ? URL.createObjectURL(spot.photo) : undefined), [spot?.photo]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => { document.title = BRAND.name; }, []);
  if (!ready) return null;

  const take = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true); setMsg(''); setScan('');
    const cam = sinceTap(); // time since the tap, which includes the camera app and the file handover
    const t0 = performance.now();
    const secs = () => ((performance.now() - t0) / 1000).toFixed(1);
    try {
      const shot = await readShot(f);
      const at = Date.now();
      const prep = secs();
      let saved = '...'; // the photo is on screen at once; the write to the device finishes in the background
      void add({ at, row: '', qr: false, lat: shot.lat, lon: shot.lon, photo: shot.photo }).then(() => { saved = secs(); });
      // No GPS in the photo itself: use the phone's position from the tap (waiting up to 4 s for it, without holding anything else up). If the page was reloaded while the camera was open there is no tap fix: ask now.
      const pos = shot.lat !== undefined ? undefined : (fix.current ?? currentPosition());
      void pos?.then((p) => { if (p) void located(at, p); }); // a slow fix still lands, after the status line has stopped waiting
      const where: Promise<string> = pos ? Promise.race([pos.then((p) => (p ? 'phone' : `none (${gpsWhy || 'unknown'})`)), new Promise<string>((r) => setTimeout(() => r('none (still waiting)'), 4000))]) : Promise.resolve('photo');
      setScan('Looking for a QR code...');
      shot.qr.then(
        // Timings: photo = from the camera returning the file to the photo on screen, scan = until the scan finished.
        async (text) => { if (text) scanned(at, text); const gps = await where; setScan(`QR ${text ? 'found' : 'none'}. Camera ${cam ? `${cam.secs} s${cam.reloaded ? ' (page reloaded)' : ''}` : '?'}. Photo ${prep} s, saved ${saved} s, scan ${secs()} s. GPS ${gps}. Build ${__BUILD__}`); setTimeout(() => setScan(''), 6000); },
        (e) => setScan(`QR scan failed: ${e instanceof Error ? e.message : e}. Photo ${prep} s. Build ${__BUILD__}`),
      );
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Could not read the photo'); }
    setBusy(false);
    if (file.current) file.current.value = '';
  };

  const share = async () => {
    if (!spot) return;
    const text = shareText(spot);
    try {
      const android = (window as unknown as { AndroidShare?: { share(text: string, jpegBase64: string): void } }).AndroidShare;
      if (android) { android.share(text, await toBase64(spot.photo)); return; } // the Android app: the WebView has no navigator.share
      const files = [new File([spot.photo], 'bike-spot.jpg', { type: 'image/jpeg' })];
      if (navigator.canShare?.({ files })) await navigator.share({ files, text });
      else if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setMsg('Sharing is not available here. Message copied.'); }
    } catch (e) { if ((e as Error).name !== 'AbortError') setMsg('Could not open the share sheet.'); }
  };

  return (
    <div className="screen">
      <input ref={file} type="file" accept="image/*" capture="environment" hidden aria-label="Camera" onChange={(e) => void take(e.target.files?.[0])} />
      <div className="stage">
        {!spot && (
          <section className="empty">
            <Ico n="directions_bike" className="empty-icon" />
            <h1>{BRAND.name}</h1>
            <p>{BRAND.tagline}</p>
          </section>
        )}
        {spot && (
          <>
            <img className="shot" src={url} alt="Photo of the bike spot" />
            <p className="meta">{when(spot.at)}</p>
            {scan && <p className="scan" role="status">{scan}</p>}
            <label className="rowfield">
              {spot.qr && <Ico n="qr_code" className="qr-ico" />}
              <input aria-label="Row or note" placeholder="Row or note" value={spot.row} onChange={(e) => edit({ row: e.target.value })} />
            </label>
          </>
        )}
      </div>
      {msg && <p className="msg" role="status">{msg}</p>}
      {spot && (
        <div className="small-row">
          <button className="pill" disabled={!hasGps(spot)} onClick={() => setMap(true)} aria-label="Map"><Ico n={hasGps(spot) ? 'location_on' : 'location_off'} />Map</button>
          <button className="pill" onClick={() => void share()}><Ico n="share" />Share</button>
          <m-icon-button aria-label="Delete this photo" icon={icon('delete')} onClick={() => { del(); setMsg(''); setScan(''); }} />
        </div>
      )}
      <button className="take-btn" disabled={busy} onClick={() => { tapped(); fix.current = currentPosition(); file.current?.click(); }}><Ico n="photo_camera" />{busy ? 'Saving...' : 'Take photo'}</button>

      <Dialog open={map} title="Map" onClose={() => setMap(false)} actions={<m-button variant="text" onClick={() => setMap(false)}>Close</m-button>}>
        {spot && hasGps(spot) && (
          <>
            <MapView lat={spot.lat} lon={spot.lon} />
            <a className="pill wide" href={mapsUrl(spot)} target="_blank" rel="noreferrer">Open in Google Maps</a>
          </>
        )}
      </Dialog>
    </div>
  );
}
