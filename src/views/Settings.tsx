import { BRAND } from '../brand';
import { live } from '../model';
import { useStore } from '../store';
import { Section } from '../ui';
import { useConnect } from './connect/useConnect';
import { ConnectSteps } from './connect/ConnectSteps';

export function Settings() {
  const { state } = useStore();
  const c = useConnect();
  const counts = `${live(state.spots).length} bike spots`;

  return (
    <>
      <Section title="Sync"><ConnectSteps c={c} /></Section>
      <Section title="Data">
        <p className="line">{counts}.</p>
      </Section>
      <Section title="About">
        <p className="line">{BRAND.name}: {BRAND.tagline}</p>
        <p className="line"><a href={BRAND.repo} target="_blank" rel="noreferrer">Source on GitHub</a> - build {__BUILD__}</p>
      </Section>
    </>
  );
}
