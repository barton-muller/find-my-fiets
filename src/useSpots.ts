import { useCallback, useEffect, useRef, useState } from 'react';
import { get, set } from './storage';
import { remove as dropCur, take, withScan, type Spot, type State } from './spot';

// Local only: the current spot and one previous one live in IndexedDB (photos as Blobs).
export function useSpots() {
  const [state, setState] = useState<State>({});
  const [ready, setReady] = useState(false);
  const ref = useRef<State>({});
  const commit = useCallback((next: State) => { ref.current = next; setState(next); return set('state', next); }, []);
  useEffect(() => { void get<State>('state').then((s) => { if (s) { ref.current = s; setState(s); } setReady(true); }); }, []);
  return {
    ready, state,
    add: (spot: Spot) => commit(take(ref.current, spot)), // resolves once the photo is written to the device
    del: () => commit(dropCur(ref.current)),
    edit: (patch: Pick<Spot, 'row'>) => ref.current.cur && commit({ ...ref.current, cur: { ...ref.current.cur, ...patch, qr: false } }),
    scanned: (at: number, text: string) => commit(withScan(ref.current, at, text)),
  };
}
