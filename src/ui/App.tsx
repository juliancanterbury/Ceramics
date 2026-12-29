import { BackupPanel } from './BackupPanel.tsx';
import { MixesPanel } from './MixesPanel.tsx';
import { PlasterCalculator } from './PlasterCalculator.tsx';
import { useCeramicsData } from './useCeramicsData.ts';

export function App() {
  const { data, update, problem } = useCeramicsData();
  return (
    <main>
      <h1>Plaster mould</h1>
      {problem && <p className="message error" role="alert">{problem}</p>}
      <PlasterCalculator data={data} update={update} />
      <MixesPanel data={data} update={update} />
      <BackupPanel data={data} update={update} />
    </main>
  );
}
