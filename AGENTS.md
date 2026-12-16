# AGENTS.md

`CLAUDE.md` is a symlink to this file.

Find my fiets: one screen, take a photo of where you parked your bike. Built from `md3-git-app-starter` (React 19, TypeScript, Vite, mtrl), then stripped of sync and settings. Local only, no backend.

## Commands
- `npm run dev`, `npm run build`, `npm test` (pure checks in Node), `npm run test:ui` (Playwright, phone and desktop).

## Behaviour
- No header, no navigation, never scrolls (`.screen` is 100dvh). Photo with the time on top, one "Row or note" field over the bottom of the photo (a QR scan fills it), buttons Map (faded with a slashed marker when there is no GPS) / Share / Delete, photo button at the bottom.
- State is `{ cur, prev }` in IndexedDB (`src/useSpots.ts`, rules in `src/spot.ts`). A new photo pushes `cur` to `prev` and drops the old `prev`. Delete restores `prev`.
- `src/photo.ts` reads EXIF GPS and decodes a 1600 px preview (files over 1.2 MB are decoded already shrunk, since a 50 MP decode took seconds on the phone), and the QR worker decodes its own copy of the file at up to 2400 px and scans it for a QR code (`src/qr.ts`, run in a Web Worker, `src/qrWorker.ts`, so a slow decode never blocks the screen): built-in BarcodeDetector if it supports QR, else zxing-wasm loaded lazily (wasm is cached at runtime, not precached). A scan fills the row only if it is still empty.
- GPS: the Android camera app usually writes no location, so the photo button also asks the phone for its position (`currentPosition` in `src/photo.ts`, started at the tap, applied late if it is slow) and uses it only when the photo has none. Status line shows `GPS photo|phone|none`. The manifest needs `ACCESS_FINE_LOCATION`/`ACCESS_COARSE_LOCATION` or the WebView never asks.
- Share is `navigator.share` with the photo file and text. In the Android app the WebView has no Web Share API, so `src/App.tsx` calls `window.AndroidShare.share(text, jpegBase64)`, a native bridge in `MainActivity.kt` (`ShareBridge`) that opens the system share sheet with the photo. Map is Leaflet + OpenStreetMap in a dialog.
- Test fixtures in `tests/fixtures/`: two real rack photos with QR labels (`rack-qr*.jpg`), and two generated ones with and without EXIF GPS.
- The service worker updates itself (`registerSW` in `src/main.tsx`): it checks whenever the app comes to the front and reloads when a new version is ready.

## Starter updates
`.starter.json` pins the starter version this app was last synced with (v0.2.2; v0.3.0 exists but adds share links and a compliance check this app does not want). A weekly workflow (`sync-starter.yml`) opens a pull request when a newer starter release exists; `npm run sync:starter` does it by hand (`--dry` to preview). `.starter-ignore` lists what this app skips on purpose: sync, auth, Settings, and the files it keeps its own version of (`vite.config.ts`, `Dialog.tsx`, `ui.tsx`, dependencies). CI (`check.yml`) runs type check, `npm test`, build and `npm run test:ui` on every pull request. Merge only when it is green, then confirm the live site.

## Lessons: photos on a phone (found the hard way, 2026-12-16)
A 12 to 50 MP camera photo was 13 s on a real phone and under 1 s on the Mac. The Mac never showed it. What fixed it:
- **Measure on the phone.** A timing line on screen (`Camera / Photo / saved / scan / Build`, see `src/App.tsx`) and a standalone step-by-step page (`bench.html`) found the cause in two rounds. Guessing and desktop tests found nothing.
- **Never store a Blob object in IndexedDB on Android.** Store raw bytes (`ArrayBuffer`) under their own key and write only what changed (`src/useSpots.ts`). Writing both photos as Blobs on every change made the second photo take 13 s. The first was fast, which hid it.
- **Do not decode a camera file at full size.** Files over 1.2 MB are decoded already shrunk (`createImageBitmap` with `resizeWidth`, `src/photo.ts`). Show the photo first; do the other work after.
- **Run slow work in a Web Worker** (QR scan, `src/qrWorker.ts`) and `terminate()` it when it is done, so its memory (the 1 MB decoder) is not kept between photos.
- **GPS must be read from the original file** (the resize drops EXIF). `exifr` lite, loaded on first photo.
- **The camera app is not your code.** With `<input capture>`, time spent in the camera app and the file handover is outside the page's timers. The status line measures from the tap (kept in `sessionStorage`, since Chrome may reload the page).
- **Test with realistic files.** A generated 50 MP JPEG, an EXIF-rotated one and a 12 MP QR image are how the resize, orientation and QR paths were checked. The first desktop run always looks fine.
- **The PWA must update itself.** `registerSW` in `src/main.tsx` checks on focus and reloads. Without it an installed copy kept running old code, and only incognito showed the new build. Show the build number somewhere so you can tell.
- **QR on the web:** the built-in `BarcodeDetector` can exist and still find nothing, so fall back to zxing-wasm. jsQR found 0 of 23 real rack photos, zxing found 2. Small labels in a downscaled photo are the limit, so scan a decent size (2400 px wide) not the preview.

## Android app (Tauri shell, added 2026-12-16)
`src-tauri/` is the starter's shell around the same `dist/` web build, renamed with `scripts/rename.mjs` (identifier `eu.mullerwager.findmyfiets`, never change it after release). The icon is still the starter's. The Tauri CSP in `tauri.conf.json` is the web CSP (wasm for the QR fallback, OpenStreetMap tiles), not the starter's. The oauth and opener plugins in `src-tauri/` are unused here.
- Debug APK: `. ~/.nix-profile/etc/profile.d/hm-session-vars.sh; export NDK_HOME=$ANDROID_HOME/ndk/30.0.16248370; npx tauri android build --debug --apk --target aarch64`, output `src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk` (package `eu.mullerwager.findmyfiets.debug`). `npm run test:android` builds it and checks it launches on the emulator.
- Releases (done 2026-12-16, v0.1.0): `.github/workflows/release.yml` is Android only (no macOS job, listed in `.starter-ignore`). It builds a signed APK and publishes a GitHub Release when `version` in `package.json` changes on `main`, or by hand: `gh workflow run Release -f publish=true` (leave publish off for a dry run). The signing key and its password are in `~/.config/appdev/android-keys/find-my-fiets.{jks,env}` and, as secrets, on the repo. **Back that folder up: without the key, installed copies can never be updated** (they would have to be uninstalled first). To release: bump `version`, push to `main`, wait for the Release workflow. Obtainium: add `https://github.com/barton-muller/find-my-fiets`.
- Android WebView lessons (2026-12-16): (1) `<input capture>` opened the media picker, not the camera, because Android 11+ hides other apps unless the manifest has `<queries>` for `android.media.action.IMAGE_CAPTURE` (added to `AndroidManifest.xml`; the picker also made photos take 13 s). (2) The WebView has no `navigator.share`: the `ShareBridge` in `MainActivity.kt` (`addJavascriptInterface` in `onWebViewCreate`) writes the photo to the cache and starts `ACTION_SEND` through the manifest's FileProvider. The chooser needs `clipData` and the read-grant flag on both intents, or its preview is denied. (3) Check with the emulator: `adb shell input tap` the photo button, the log shows `START act=android.media.action.IMAGE_CAPTURE`; take a photo in the emulator camera, then Share shows the sheet.
- `MainActivity.kt` and `AndroidManifest.xml` are starter files this app has edited by hand (they are in `.starter-ignore` or not synced), so a sync will not overwrite the edits.
