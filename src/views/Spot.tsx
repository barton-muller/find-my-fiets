import { useRef, useState } from 'react';
import { icon } from '../icons';
import { MapView } from '../MapView';
import { live } from '../model';
import { dataToFile, readShot } from '../photo';
import { coords, hasGps, latest, mapsUrl, shareText, when } from '../spot';
import { useStore } from '../store';
import { Empty, Ico } from '../ui';

// Home: the newest photo (or the one picked in History), the big photo button, and small buttons for map, share and delete.
export function SpotView({ selected, onSelect }: { selected: string | null; onSelect: (id: string | null) => void }) {
  const { state, put, remove } = useStore();
  const file = useRef<HTMLInputElement>(null);
  const [map, setMap] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const spots = live(state.spots);
  const newest = latest(spots);
  const spot = (selected && state.spots[selected] && !state.spots[selected].deleted ? state.spots[selected] : undefined) ?? newest;
  const photo = spot && state.photos[spot.id]?.data;

  const take = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true); setMsg(''); setMap(false);
    try {
      const shot = await readShot(f);
      const id = put('spots', { at: Date.now(), row: '', note: '', lat: shot.lat, lon: shot.lon });
      put('photos', { id, data: shot.data });
      onSelect(null);
    } catch (e) { setMsg(e instanceof Error ? e.message : 'Could not read the photo'); }
    setBusy(false);
    if (file.current) file.current.value = '';
  };

  const share = async () => {
    if (!spot) return;
    const text = shareText(spot);
    try {
      const files = photo ? [await dataToFile(photo, 'bike-spot.jpg')] : [];
      if (files.length && navigator.canShare?.({ files })) await navigator.share({ files, text });
      else if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setMsg('Copied the message. Paste it in a chat.'); }
    } catch (e) { if ((e as Error).name !== 'AbortError') { await navigator.clipboard?.writeText(text).catch(() => {}); setMsg('Copied the message. Paste it in a chat.'); } }
  };
  const copy = async () => { if (spot) { await navigator.clipboard?.writeText(shareText(spot)).catch(() => {}); setMsg('Copied the message.'); } };

  return (
    <>
      <input ref={file} type="file" accept="image/*" capture="environment" hidden aria-label="Camera" onChange={(e) => void take(e.target.files?.[0])} />
      {!spot && <Empty icon="directions_bike" title="No bike spot yet" text="Take a photo of where you parked." />}
      {spot && (
        <section className="spot">
          {photo ? <img className="shot" src={photo} alt="Photo of the bike spot" /> : <div className="shot none">Photo not synced yet</div>}
          <p className="line when-line">{when(spot.at)}{hasGps(spot) && ` - ${coords(spot)}`}</p>
          <div className="fields">
            <m-textfield label="Row or code" variant="outlined" value={spot.row} onChange={(e: any) => put('spots', { id: spot.id, row: e.target.value })} />
            <m-textfield label="Note" variant="outlined" value={spot.note} onChange={(e: any) => put('spots', { id: spot.id, note: e.target.value })} />
          </div>
          <div className="small-row">
            {hasGps(spot) && <m-button variant="tonal" aria-pressed={map} onClick={() => setMap(!map)}><Ico n="location_on" />GPS</m-button>}
            <m-button variant="tonal" disabled onClick={() => {}} title="Waiting for QR examples"><Ico n="qr_code_scanner" />Scan QR</m-button>
            <m-button variant="tonal" onClick={() => void share()}><Ico n="share" />Share</m-button>
            <m-icon-button aria-label="Copy message" icon={icon('content_copy')} onClick={() => void copy()} />
            <m-icon-button aria-label="Delete this spot" icon={icon('delete')} onClick={() => { remove('spots', spot.id); remove('photos', spot.id); onSelect(null); }} />
          </div>
          {map && hasGps(spot) && (
            <>
              <MapView lat={spot.lat} lon={spot.lon} />
              <p className="line"><a href={mapsUrl(spot)} target="_blank" rel="noreferrer">Open in Google Maps</a></p>
            </>
          )}
          {selected && spot !== newest && <m-button variant="text" onClick={() => onSelect(null)}>Back to the latest</m-button>}
        </section>
      )}
      {msg && <p className="line err" role="status">{msg}</p>}
      <div className="take">
        <button className="take-btn" disabled={busy} onClick={() => file.current?.click()}><Ico n="photo_camera" />{busy ? 'Saving...' : 'Take photo'}</button>
      </div>
    </>
  );
}
