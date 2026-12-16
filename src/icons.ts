// Inline SVG icons from Material Symbols (outlined, 400). Add a name to the glob to bundle it.
// Only the files listed here are bundled.
const files = import.meta.glob('../node_modules/@material-symbols/svg-400/outlined/{photo_camera,location_on,map,share,qr_code,edit_note,delete,directions_bike}.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
// The files carry no fill, which renders black inside shadow roots: make every icon follow the text colour.
const byName = (n: string) => (files[`../node_modules/@material-symbols/svg-400/outlined/${n}.svg`] ?? '').replace('<svg', '<svg fill="currentColor"');

export const icon = byName;
