/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare const __BUILD__: string;
declare module '*.svg?raw' { const s: string; export default s; }
declare module 'mtrl/themes/*';

declare module 'exifr/dist/lite.esm.mjs' { import exifr from 'exifr'; export default exifr; }
