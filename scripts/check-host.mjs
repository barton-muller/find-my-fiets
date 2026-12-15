// Two-device sync scenario against a REAL git server (the env Gitea by default). Run `gitea-up` first (see ../env).
//   npm run test:host                      local Gitea
//   HOST_URL=https://gitlab.com/me/data.git HOST_TOKEN=... npm run test:host      any host; uses a throwaway branch
import { createStore, storeFromUrl } from 'git-as-backend/store';
import { readFileSync } from 'node:fs';
import { emptyState } from '../src/model.ts';
import { syncState } from '../src/syncCore.ts';

const local = !process.env.HOST_URL;
const url = process.env.HOST_URL ?? 'http://localhost:3000/tester/app-data.git';
const token = process.env.HOST_TOKEN ?? readFileSync(`${process.env.HOME}/dev/appdev/env/.state/gitea/token`, 'utf8').trim();
const branch = `starter-test-${Date.now()}`;
const u = new URL(url);
const open = async () => {
  const s = local
    ? createStore('forgejo', { repo: u.pathname.replace(/^\/|\.git$/g, ''), origin: u.origin, token, branch, folder: 'waar-is-mijn-fiets' })
    : await storeFromUrl(url, { token, branch, folder: 'waar-is-mijn-fiets' });
  await s.ensureBranch();
  return s;
};
let failed = 0;
const check = (n, ok) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}`); if (!ok) failed++; };
const task = (id, text, updatedAt, extra = {}) => ({ id, at: updatedAt, row: text, note: '', updatedAt, ...extra });

const A = emptyState(); A.spots.a = task('a', 'from A', 10);
const B = emptyState(); B.spots.b = task('b', 'from B', 11);
const ra = await syncState(await open(), A, null);
const rb = await syncState(await open(), B, null);
const ra2 = await syncState(await open(), ra.state, ra.base);
check('two devices converge', !!rb.state.spots.a && !!ra2.state.spots.b);
const gone = structuredClone(rb.state); gone.spots.a = { ...gone.spots.a, deleted: true, updatedAt: 99 };
const rb2 = await syncState(await open(), gone, rb.base);
const ra3 = await syncState(await open(), ra2.state, ra2.base);
check('a delete reaches the other device as a tombstone', ra3.state.spots.a?.deleted === true && rb2.state.spots.a?.deleted === true);
const again = await syncState(await open(), ra3.state, ra3.base);
check('syncing again pushes nothing', again.pushed === 0);
console.log(`(throwaway branch ${branch})`);
process.exit(failed ? 1 : 0);
