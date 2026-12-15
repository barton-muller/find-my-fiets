import { live } from '../model';
import { useStore } from '../store';
import { Empty } from '../ui';
import { hasGps, when } from '../spot';

export function History({ onPick }: { onPick: (id: string) => void }) {
  const { state } = useStore();
  const spots = live(state.spots).sort((a, b) => b.at - a.at);
  if (!spots.length) return <Empty icon="history" title="No history" text="Photos you take show up here." />;
  return (
    <div className="list">
      {spots.map((s) => (
        <button className="item" key={s.id} onClick={() => onPick(s.id)}>
          {state.photos[s.id] ? <img className="thumb" src={state.photos[s.id].data} alt="" /> : <span className="thumb" />}
          <span className="item-text">
            <span className="item-name">{s.row.trim() ? `Row ${s.row.trim()}` : 'Bike spot'}</span>
            <span className="item-note">{when(s.at)}{hasGps(s) ? ' - GPS' : ''}{s.note && ` - ${s.note}`}</span>
          </span>
        </button>
      ))}
    </div>
  );
}
