import { useCallback, useEffect, useRef, useState } from 'react';
import { batch, get } from './storage';
import { remove as dropCur, take, withLocation, withScan, type Spot, type State } from './spot';

// Local only: the current spot and one previous one live in IndexedDB. Each is stored as a small record plus its photo as raw bytes
// under its own key, so a new photo or an edit writes only what changed (never both photos, never a Blob object).
type Meta = Omit<Spot, 'photo'>;
const SLOTS = ['cur', 'prev'] as const;
const photoKey = (at: number) => `photo-${at}`;

async function load(): Promise<State> {
  const out: State = {};
  for (const k of SLOTS) {
    const m = await get<Meta>(k);
    const bytes = m && (await get<ArrayBuffer>(photoKey(m.at)));
    if (m && bytes) out[k] = { ...m, photo: new Blob([bytes], { type: 'image/jpeg' }) };
  }
  return out;
}

async function save(old: State, next: State) {
  const puts: [IDBValidKey, unknown][] = [], dels: IDBValidKey[] = [];
  for (const k of SLOTS) {
    const n = next[k];
    if (n === old[k]) continue;
    if (!n) { dels.push(k); continue; }
    const { photo, ...meta } = n;
    if (!SLOTS.some((s) => old[s]?.at === n.at)) puts.push([photoKey(n.at), await photo.arrayBuffer()]); // a new photo
    puts.push([k, meta]);
  }
  for (const k of SLOTS) { // photos no longer used by either slot
    const o = old[k];
    if (o && !SLOTS.some((s) => next[s]?.at === o.at)) dels.push(photoKey(o.at));
  }
  if (puts.length || dels.length) await batch(puts, dels); // one transaction, so a crash never leaves half a change
}

export function useSpots() {
  const [state, setState] = useState<State>({});
  const [ready, setReady] = useState(false);
  const ref = useRef<State>({});
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const commit = useCallback((next: State) => {
    const old = ref.current;
    ref.current = next;
    setState(next);
    return (queue.current = queue.current.then(() => save(old, next)).catch(() => {})); // writes run one after the other
  }, []);
  useEffect(() => { void load().then((s) => { ref.current = s; setState(s); setReady(true); }); }, []);
  return {
    ready, state,
    add: (spot: Spot) => commit(take(ref.current, spot)), // resolves once the photo is written to the device
    del: () => commit(dropCur(ref.current)),
    edit: (patch: Pick<Spot, 'row'>) => ref.current.cur && commit({ ...ref.current, cur: { ...ref.current.cur, ...patch, qr: false } }),
    scanned: (at: number, text: string) => commit(withScan(ref.current, at, text)),
    located: (at: number, pos: { lat: number; lon: number }) => commit(withLocation(ref.current, at, pos)),
  };
}
