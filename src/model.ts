import { mergeRecords, mergeText } from 'git-as-backend/merge';

// Every record has an id (its key), an `updatedAt` (epoch ms) and, once deleted, `deleted: true`. Deletes are tombstones, never removals,
// so a delete reaches other devices and is not undone by one that still has the record. The newest `updatedAt` wins per record.
export interface Rec { id: string; updatedAt: number; deleted?: boolean; sample?: boolean }
// A spot is one parked-bike photo. The JPEG sits in `photos` (same id), so the small spots file stays quick to sync.
export interface Spot extends Rec { at: number; row: string; note: string; lat?: number; lon?: number }
export interface Photo extends Rec { data: string } // JPEG as a data URL

export interface State { spots: Record<string, Spot>; photos: Record<string, Photo> }
export type Kind = keyof State;
export const KINDS: readonly Kind[] = ['spots', 'photos'];
export const emptyState = (): State => ({ spots: {}, photos: {} });

export const FILE = (k: Kind) => `${k}.json`;
export const isDataPath = (p: string) => KINDS.some((k) => FILE(k) === p);

const sorted = <T extends Rec>(r: Record<string, T>) => Object.fromEntries(Object.entries(r).sort(([a], [b]) => (a < b ? -1 : 1)));
const parse = (t: string | undefined): Record<string, Rec> => {
  try { const v = t ? JSON.parse(t) : {}; return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; }
};

// One JSON file per kind, records keyed by id. Sample records stay on the device.
export function toFiles(s: State): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of KINDS) {
    const live = Object.fromEntries(Object.entries(s[k]).filter(([, r]) => !r.sample));
    out[FILE(k)] = `${JSON.stringify(sorted(live), null, 2)}\n`;
  }
  return out;
}
export function fromFiles(files: Record<string, string>): State {
  const s = emptyState();
  for (const k of KINDS) (s[k] as Record<string, Rec>) = parse(files[FILE(k)]);
  return s;
}
export function mergeState(a: State, b: State): State {
  const s = emptyState();
  for (const k of KINDS) (s[k] as Record<string, Rec>) = mergeRecords<Rec>(a[k], b[k]);
  return s;
}

// The merge `syncFiles` calls for each file: records merge per id, newest wins. Other files use the library's default text rule.
export function mergeFile(path: string, base: string | undefined, local: string | undefined, remote: string | undefined): string | null {
  if (!isDataPath(path)) return mergeText(path, base, local, remote);
  if (local === undefined) return remote ?? null;
  if (remote === undefined) return local;
  return `${JSON.stringify(sorted(mergeRecords<Rec>(parse(local), parse(remote))), null, 2)}\n`;
}

export const id = () => Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4);
export const live = <T extends Rec>(r: Record<string, T>) => Object.values(r).filter((x) => !x.deleted);
