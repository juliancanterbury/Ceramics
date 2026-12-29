import { useEffect, useState } from 'react';
import { calculatePlasterMix, type PlasterMixResult } from '../core/plaster.ts';
import { addCopy, type SharedMould } from '../data/share.ts';
import type { SavedMould } from '../data/types.ts';
import { holdPiece, keepPiece } from '../model/pieces.ts';
import { MouldView } from './MouldView.tsx';
import type { UpdateData } from './useCeramicsData.ts';
import { Weights } from './Weights.tsx';

function weigh({ mould, mix }: SharedMould): PlasterMixResult | undefined {
  try {
    return calculatePlasterMix({ ...mould, mix });
  } catch {
    return undefined;
  }
}

/** What someone sees when they open a link to a mould. Nothing is saved on their device unless they ask. */
export function SharedPage({ id, update, onLeave }: { id: string; update: UpdateData; onLeave: (saved?: SavedMould) => void }) {
  const [shared, setShared] = useState<SharedMould>();
  const [problem, setProblem] = useState<{ text: string; canRetry: boolean }>();
  const [attempt, setAttempt] = useState(0);
  const [saveError, setSaveError] = useState(false);

  useEffect(() => {
    let ended = false;
    setShared(undefined);
    setProblem(undefined);
    (async () => {
      const cloud = await import('../data/cloud.ts');
      const found = await cloud.findShared(id);
      if (ended) return;
      if (!found) {
        setProblem({ text: 'This link no longer works. Ask whoever sent it for a new one.', canRetry: false });
        return;
      }
      // The weights can be read while the 3D model is still on its way.
      setShared(found);
      const packed = found.mould.model && await cloud.downloadShared(id, found.mould.model.id);
      if (packed) holdPiece(found.mould.model!.id, packed);
    })().catch(() => {
      if (!ended) setProblem({ text: 'The mould could not be loaded. Check your connection.', canRetry: true });
    });
    return () => { ended = true; };
  }, [id, attempt]);

  const name = shared?.mould.name;
  useEffect(() => {
    if (!name) return;
    const usual = document.title;
    document.title = name;
    return () => { document.title = usual; };
  }, [name]);

  async function save() {
    if (!shared) return;
    setSaveError(false);
    let copy: SavedMould | undefined;
    try {
      if (shared.mould.model) await keepPiece(shared.mould.model.id);
      if (update(data => { const added = addCopy(data, shared); copy = added.copy; return added.data; })) return onLeave(copy);
    } catch { /* storage is full or blocked */ }
    setSaveError(true);
  }

  const result = shared && weigh(shared);
  const s = shared?.mould.shape;
  return (
    <>
      <h1>{name ?? 'Shared mould'}</h1>
      {problem ? (
        <div className="stack">
          <p className="message error" role="alert">{problem.text}</p>
          {problem.canRetry && <div className="buttons"><button type="button" onClick={() => setAttempt(n => n + 1)}>Try again</button></div>}
        </div>
      ) : !shared || !s ? <p role="status">Opening the mould…</p> : (
        <>
          {shared.mould.model && <MouldView model={shared.mould.model} shape={s} unit={shared.mould.unit} start={shared.view} waiting="Loading the 3D view…" />}
          <section className="result" aria-label="Weigh out">
            <h2>Weigh out</h2>
            {result ? <Weights result={result} /> : <p className="error-text">The weights for this mould could not be worked out.</p>}
            <dl className="breakdown">
              <div><dt>Mould inside</dt><dd>{s.kind === 'box' ? `${s.length} × ${s.width} × ${s.height}` : `${s.diameter} across × ${s.height}`} {shared.mould.unit}</dd></div>
              <div><dt>Mix</dt><dd>1 water : {shared.mix.plasterPerWater} plaster</dd></div>
              <div><dt>Extra for waste</dt><dd>{shared.mould.wastePercent}%</dd></div>
            </dl>
          </section>
        </>
      )}
      <div className="buttons">
        {shared && <button type="button" className="primary" onClick={() => void save()}>Save a copy</button>}
        <button type="button" onClick={() => onLeave()}>Open the calculator</button>
      </div>
      {saveError && <p className="message error" role="alert">The copy could not be saved: this browser's storage is full or blocked.</p>}
    </>
  );
}
