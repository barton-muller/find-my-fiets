import { useEffect, useRef } from 'react';
import { icon } from './icons';

// Leaflet with OpenStreetMap tiles and one marker. The marker is a Material Symbols pin, so no image files are needed.
export function MapView({ lat, lon }: { lat: number; lon: number }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let off = () => {};
    void (async () => {
      const [{ default: L }] = await Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]); // map code loads only when opened
      if (!el.current) return;
      const map = L.map(el.current).setView([lat, lon], 17);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(map);
      L.marker([lat, lon], { icon: L.divIcon({ className: 'pin', html: icon('location_on'), iconSize: [40, 40], iconAnchor: [20, 38] }) }).addTo(map);
      const fit = setTimeout(() => map.invalidateSize(), 350); // the dialog is still animating open when the map is made
      off = () => { clearTimeout(fit); map.remove(); };
    })();
    return () => off();
  }, [lat, lon]);
  return <div className="map" ref={el} role="img" aria-label="Map with the bike spot" />;
}
