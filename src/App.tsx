import { useEffect, useState } from 'react';
import { AppShell, type ShellView } from './AppShell';
import { BRAND } from './brand';
import { icon } from './icons';
import { useStore } from './store';
import { configured } from './sync';
import { Ico } from './ui';
import { History } from './views/History';
import { Settings } from './views/Settings';
import { SpotView } from './views/Spot';

const IDS = ['spot', 'history', 'settings'] as const;
type View = (typeof IDS)[number];
const TITLES: Record<View, string> = { spot: 'Bike spot', history: 'History', settings: 'Settings' };
const read = (): View => { const h = location.hash.replace(/^#\/?/, '') as View; return IDS.includes(h) ? h : 'spot'; };

export function App() {
  const [view, setView] = useState<View>(read);
  const [selected, setSelected] = useState<string | null>(null);
  const { ready, status, undo, redo, canUndo, canRedo, sync, cfg } = useStore();
  useEffect(() => {
    const on = () => setView(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  // A sign-in that returns to this page rewrites the address without a hashchange: read it again once the start is done.
  useEffect(() => { if (ready) setView(read()); }, [ready]);
  useEffect(() => { document.title = `${TITLES[view]} - ${BRAND.name}`; }, [view]);
  if (!ready) return null;

  const go = (v: View) => { setView(v); location.hash = `#/${v}`; };
  const views: ShellView[] = [
    { id: 'spot', label: 'Spot', icon: icon('directions_bike') },
    { id: 'history', label: 'History', icon: icon('history') },
    { id: 'settings', label: 'Settings', icon: icon('settings'), badge: configured(cfg) ? 0 : 1 },
  ];
  const cloud = { off: ['cloud_off', configured(cfg) ? 'Not synced' : 'Set up sync'], idle: ['cloud_done', 'Synced'], syncing: ['sync', 'Syncing'], error: ['sync_problem', 'Sync failed'] }[status];
  const actions = (
    <>
      <button className={`sync ${status}`} onClick={() => (status === 'off' ? go('settings') : void sync())} aria-label={`${cloud[1]}. ${status === 'off' ? 'Open settings' : 'Sync now'}`}>
        <Ico n={cloud[0]} />{cloud[1]}
      </button>
      <m-icon-button aria-label="Undo" icon={icon('undo')} disabled={canUndo ? undefined : true} onClick={undo} />
      <m-icon-button aria-label="Redo" icon={icon('redo')} disabled={canRedo ? undefined : true} onClick={redo} />
    </>
  );

  return (
    <AppShell views={views} active={view} onChange={(v) => go(v as View)} title={TITLES[view]} actions={actions}
      variant={new URLSearchParams(location.search).get('bar') === 'pill' ? 'pill' : 'bar'}>
      {view === 'spot' && <SpotView selected={selected} onSelect={setSelected} />}
      {view === 'history' && <History onPick={(id) => { setSelected(id); go('spot'); }} />}
      {view === 'settings' && <Settings />}
    </AppShell>
  );
}
