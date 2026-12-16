// Pure helpers, no React or browser APIs, so `npm test` runs them in Node.
// The app keeps at most two spots: `cur` (shown) and `prev` (kept only so a mistaken photo can be deleted).
export interface Spot { at: number; row: string; qr: boolean; lat?: number; lon?: number; photo: Blob }
export interface State { cur?: Spot; prev?: Spot }

export const take = (s: State, spot: Spot): State => ({ cur: spot, prev: s.cur });
export const remove = (s: State): State => ({ cur: s.prev });
// A scan result fills the row only while it is still empty, so it never overwrites what the user typed.
export const withScan = (s: State, at: number, text: string): State =>
  s.cur && s.cur.at === at && !s.cur.row ? { ...s, cur: { ...s.cur, row: text, qr: true } } : s;

// The phone's own position, taken when the photo button was tapped, fills in a photo that carries no GPS data (many camera apps do
// not tag location). It never replaces a position read from the photo, and only applies to the photo it was taken for.
export const withLocation = (s: State, at: number, pos: { lat: number; lon: number }): State =>
  s.cur && s.cur.at === at && !hasGps(s.cur) ? { ...s, cur: { ...s.cur, lat: pos.lat, lon: pos.lon } } : s;

export const hasGps = (s: Pick<Spot, 'lat' | 'lon'>): s is { lat: number; lon: number } =>
  typeof s.lat === 'number' && typeof s.lon === 'number' && Math.abs(s.lat) <= 90 && Math.abs(s.lon) <= 180;

export const coords = (s: { lat: number; lon: number }) => `${s.lat.toFixed(5)}, ${s.lon.toFixed(5)}`;
export const mapsUrl = (s: { lat: number; lon: number }) => `https://www.google.com/maps?q=${s.lat.toFixed(6)},${s.lon.toFixed(6)}`;

export const when = (at: number, locale?: string) =>
  new Date(at).toLocaleString(locale, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// The message people paste into a chat: the row or note text, time, and a Google Maps link plus coordinates when the photo has a location.
export function shareText(s: Omit<Spot, 'photo'>, locale?: string): string {
  const lines = [s.row.trim(), `Parked ${when(s.at, locale)}`];
  if (hasGps(s)) lines.push(mapsUrl(s), coords(s));
  return lines.filter(Boolean).join('\n');
}
