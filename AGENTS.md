# AGENTS.md

`CLAUDE.md` is a symlink to this file.

Find my fiets: one screen, take a photo of where you parked your bike. Built from `md3-git-app-starter` (React 19, TypeScript, Vite, mtrl), then stripped of sync and settings. Local only, no backend.

## Commands
- `npm run dev`, `npm run build`, `npm test` (pure checks in Node), `npm run test:ui` (Playwright, phone and desktop).

## Behaviour
- No header, no navigation, never scrolls (`.screen` is 100dvh). Photo with the time on top, one "Row or note" field over the bottom of the photo (a QR scan fills it), buttons Map (faded with a slashed marker when there is no GPS) / Share / Delete, photo button at the bottom.
- State is `{ cur, prev }` in IndexedDB (`src/useSpots.ts`, rules in `src/spot.ts`). A new photo pushes `cur` to `prev` and drops the old `prev`. Delete restores `prev`.
- `src/photo.ts` reads EXIF GPS and decodes a 1600 px preview (files over 1.2 MB are decoded already shrunk, since a 50 MP decode took seconds on the phone), and the QR worker decodes its own copy of the file at up to 2400 px and scans it for a QR code (`src/qr.ts`, run in a Web Worker, `src/qrWorker.ts`, so a slow decode never blocks the screen): built-in BarcodeDetector if it supports QR, else zxing-wasm loaded lazily (wasm is cached at runtime, not precached). A scan fills the row only if it is still empty.
- Share is `navigator.share` with the photo file and text. Map is Leaflet + OpenStreetMap in a dialog.
- Test fixtures in `tests/fixtures/`: two real rack photos with QR labels (`rack-qr*.jpg`), and two generated ones with and without EXIF GPS.
- The service worker updates itself (`registerSW` in `src/main.tsx`): it checks whenever the app comes to the front and reloads when a new version is ready.
