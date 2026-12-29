import { useEffect, useState } from 'react';
import { sharedIdIn } from '../data/share.ts';
import type { SavedMould } from '../data/types.ts';
import { useUpdateReady } from './appUpdate.ts';
import { BackupPanel } from './BackupPanel.tsx';
import { GlazeCalculator } from './GlazeCalculator.tsx';
import { MixesPanel } from './MixesPanel.tsx';
import { PlasterCalculator } from './PlasterCalculator.tsx';
import { SharedPage } from './SharedPage.tsx';
import { SyncPanel } from './SyncPanel.tsx';
import { useCeramicsData } from './useCeramicsData.ts';
import { useSync } from './useSync.ts';

export function App() {
  const { data, update, problem } = useCeramicsData();
  const sync = useSync(data, update);
  const [hash, setHash] = useState(location.hash);
  const sharedId = sharedIdIn(hash);
  const onGlaze = hash === '#glaze';
  const [openFirst, setOpenFirst] = useState<SavedMould>();

  useEffect(() => {
    const check = () => setHash(location.hash);
    // Opening another link gives a hashchange, and going back and forth a popstate.
    window.addEventListener('hashchange', check);
    window.addEventListener('popstate', check);
    return () => {
      window.removeEventListener('hashchange', check);
      window.removeEventListener('popstate', check);
    };
  }, []);

  function leaveShared(saved?: SavedMould) {
    history.pushState(null, '', location.pathname);
    setOpenFirst(saved);
    setHash('');
    window.scrollTo({ top: 0 });
  }

  const updateReady = useUpdateReady();
  const warning = (
    <>
      {problem && <p className="message error" role="alert">{problem}</p>}
      {updateReady && (
        <div className="message buttons" role="status">
          <span>A new version is ready. Save your work, then update.</span>
          <button type="button" onClick={() => location.reload()}>Update now</button>
        </div>
      )}
    </>
  );
  if (sharedId) return <main>{warning}<SharedPage id={sharedId} update={update} onLeave={leaveShared} /></main>;
  return (
    <main>
      <nav aria-label="Calculators">
        <a href="#plaster" aria-current={onGlaze ? undefined : 'page'}>Plaster</a>
        <a href="#glaze" aria-current={onGlaze ? 'page' : undefined}>Glaze</a>
      </nav>
      <h1>{onGlaze ? 'Glaze' : 'Plaster mould'}</h1>
      {warning}
      {/* Both stay on the page, so switching between them keeps what is typed. */}
      <div className="page" hidden={onGlaze}>
        <PlasterCalculator data={data} update={update} uid={sync.user?.uid} openFirst={openFirst} />
        <MixesPanel data={data} update={update} />
      </div>
      <div className="page" hidden={!onGlaze}>
        <GlazeCalculator data={data} update={update} />
      </div>
      <SyncPanel sync={sync} />
      <BackupPanel data={data} update={update} />
    </main>
  );
}
