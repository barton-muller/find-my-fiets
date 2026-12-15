import type { Spot } from './model.ts';

// Pure helpers, no React or browser APIs, so `npm test` runs them in Node.
export const hasGps = (s: Pick<Spot, 'lat' | 'lon'>): s is { lat: number; lon: number } =>
  typeof s.lat === 'number' && typeof s.lon === 'number' && Math.abs(s.lat) <= 90 && Math.abs(s.lon) <= 180;

export const coords = (s: { lat: number; lon: number }) => `${s.lat.toFixed(5)}, ${s.lon.toFixed(5)}`;
export const mapsUrl = (s: { lat: number; lon: number }) => `https://www.google.com/maps?q=${s.lat.toFixed(6)},${s.lon.toFixed(6)}`;

export const when = (at: number, locale?: string) =>
  new Date(at).toLocaleString(locale, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// The message people paste into a chat: row or code, note, time, and a Google Maps link plus coordinates when the photo has a location.
export function shareText(s: Spot, locale?: string): string {
  const lines = [s.row.trim() && `Row ${s.row.trim()}`, s.note.trim(), `Parked ${when(s.at, locale)}`];
  if (hasGps(s)) lines.push(mapsUrl(s), coords(s));
  return lines.filter(Boolean).join('\n');
}

export const latest = (spots: Spot[]) => spots.filter((s) => !s.deleted).sort((a, b) => b.at - a.at)[0];
