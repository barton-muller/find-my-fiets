import { useEffect, useMemo, useRef, useState } from 'react';
import { BRAND } from './brand';
import { Dialog } from './Dialog';
import { icon } from './icons';
import { MapView } from './MapView';
import { readShot } from './photo';
import { coords, hasGps, mapsUrl, shareText, when } from './spot';
import { Ico } from './ui';
import { useSpots } from './useSpots';

// One screen, no scrolling: the photo with the row field and time over it, a row of small buttons, and the photo button at the bottom.
export function App() {
  const { ready, state, add, del, edit, scanned } = useSpots();
  const file = useRef<HTMLInputElement>(null);
  const [dialog, setDialog] = useState<'map' | 'note' | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const spot = state.cur;
  const url = useMemo(() => (spot ? URL.createObjectURL(spot.photo) : undefined), [spot?.photo]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => { document.title = BRAND.name; }, []);
  if (!ready) return null;

  const take = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true); setMsg('');
    try {
      const shot = await readShot(f);
      const at = Date.now();
      add({ at, row: '', note: '', qr: false, lat: shot.lat, lon: shot.lon, photo: shot.photo });
      void shot.qr.then((text) => { if (text) scanned(at, text); }); // fills the row when a code is found
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Could not read the photo'); }
    setBusy(false);
    if (file.current) file.current.value = '';
  };

  const share = async () => {
    if (!spot) return;
    const text = shareText(spot);
    try {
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
            <p className="meta">{when(spot.at)}{hasGps(spot) && ` · ${coords(spot)}`}</p>
            <label className="rowfield">
              {spot.qr && <Ico n="qr_code" className="qr-ico" />}
              <input aria-label="Row or code" placeholder="Row or code" value={spot.row} onChange={(e) => edit({ row: e.target.value })} />
            </label>
          </>
        )}
      </div>
      {msg && <p className="msg" role="status">{msg}</p>}
      {spot && (
        <div className="small-row">
          {hasGps(spot) && <m-button variant="tonal" onClick={() => setDialog('map')}><Ico n="map" />Map</m-button>}
          <m-button variant={spot.note ? 'filled' : 'tonal'} onClick={() => setDialog('note')}><Ico n="edit_note" />Note</m-button>
          <m-button variant="tonal" onClick={() => void share()}><Ico n="share" />Share</m-button>
          <m-icon-button aria-label="Delete this photo" icon={icon('delete')} onClick={() => { del(); setMsg(''); }} />
        </div>
      )}
      <button className="take-btn" disabled={busy} onClick={() => file.current?.click()}><Ico n="photo_camera" />{busy ? 'Saving...' : 'Take photo'}</button>

      <Dialog open={dialog === 'map'} title="Map" onClose={() => setDialog(null)} actions={<m-button variant="text" onClick={() => setDialog(null)}>Close</m-button>}>
        {spot && hasGps(spot) && (
          <>
            <MapView lat={spot.lat} lon={spot.lon} />
            <p className="line"><a href={mapsUrl(spot)} target="_blank" rel="noreferrer">Open in Google Maps</a></p>
          </>
        )}
      </Dialog>
      <Dialog open={dialog === 'note'} title="Note" onClose={() => setDialog(null)} actions={<m-button variant="filled" onClick={() => setDialog(null)}>Done</m-button>}>
        <textarea className="note-input" aria-label="Note" autoFocus value={spot?.note ?? ''} onChange={(e) => edit({ note: e.target.value })} />
      </Dialog>
    </div>
  );
}
