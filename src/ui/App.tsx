import { BackupPanel } from './BackupPanel.tsx';
import { MixesPanel } from './MixesPanel.tsx';
import { PlasterCalculator } from './PlasterCalculator.tsx';
import { SyncPanel } from './SyncPanel.tsx';
import { useCeramicsData } from './useCeramicsData.ts';
import { useSync } from './useSync.ts';

export function App() {
  const { data, update, problem } = useCeramicsData();
  const sync = useSync(data, update);
  return (
    <main>
      <h1>Plaster mould</h1>
      {problem && <p className="message error" role="alert">{problem}</p>}
      <PlasterCalculator data={data} update={update} />
      <SyncPanel sync={sync} />
      <MixesPanel data={data} update={update} />
      <BackupPanel data={data} update={update} />
    </main>
  );
}
