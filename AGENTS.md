# AGENTS.md

`CLAUDE.md` is a symlink to this file.

Waar is mijn fiets: photo of where you parked your bike, kept in the user's own git repo. Built from `md3-git-app-starter` (React 19, TypeScript, Vite, mtrl, git-as-backend).

## Commands
- `npm run dev`, `npm run build`, `npm test` (model, sync and share-text checks, Node), `npm run test:ui` (Playwright, phone and desktop), `npm run test:host` (needs `gitea-up` from `~/dev/appdev/env`).

## Data
- `spots` (`at`, `row`, `note`, optional `lat`/`lon`) and `photos` (`data`: JPEG data URL, same id as its spot). Photos are downscaled to 1600 px; GPS is read from EXIF before that (`src/photo.ts`).
- All changes go through `put` and `remove` from `useStore()`. Deletes are tombstones.
- `src/spot.ts` is pure (share text, Google Maps link) so `npm test` covers it.

## Open
- QR scanning is a disabled stub until the user has sample codes. Decoded text should fill the "Row or code" box.
- The repo has no GitHub remote yet.
