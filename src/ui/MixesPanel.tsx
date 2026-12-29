import { useState } from 'react';
import { stamp, upsert } from '../data/records.ts';
import type { CeramicsData, PlasterMix } from '../data/types.ts';
import { NumberField } from './fields.tsx';
import { parseNumber } from './format.ts';
import type { UpdateData } from './useCeramicsData.ts';

interface EditorProps { mix?: PlasterMix; inUse?: number; isLast?: boolean; update: UpdateData; onDone?: () => void }

function MixEditor({ mix, inUse = 0, isLast, update, onDone }: EditorProps) {
  const [name, setName] = useState(mix?.name ?? '');
  const [ratio, setRatio] = useState(mix ? String(mix.plasterPerWater) : '');
  const [yieldText, setYield] = useState(mix ? String(mix.yieldCm3PerLitre) : '');
  const plasterPerWater = parseNumber(ratio);
  const yieldCm3PerLitre = parseNumber(yieldText);
  const valid = name.trim() !== '' && plasterPerWater > 0 && yieldCm3PerLitre > 0
    && Number.isFinite(plasterPerWater) && Number.isFinite(yieldCm3PerLitre);
  const changed = !mix || name.trim() !== mix.name || plasterPerWater !== mix.plasterPerWater || yieldCm3PerLitre !== mix.yieldCm3PerLitre;

  function save() {
    const record = stamp({ name: name.trim(), plasterPerWater, yieldCm3PerLitre }, mix?.id);
    if (update(d => ({ ...d, plasterMixes: upsert(d.plasterMixes, record) }))) onDone?.();
  }

  function remove() {
    if (!mix || !window.confirm(`Delete the mix "${mix.name}"? This can't be undone.`)) return;
    update(d => ({ ...d, plasterMixes: d.plasterMixes.filter(m => m.id !== mix.id) }));
  }

  return (
    <form className="mix" onSubmit={e => { e.preventDefault(); save(); }}>
      <label className="field">
        <span className="field-label">Mix name</span>
        <input type="text" value={name} onChange={e => setName(e.target.value)} />
      </label>
      <NumberField label="Plaster to 1 water" suffix="kg" value={ratio} onChange={setRatio} />
      <NumberField label="Makes, per litre of water" suffix="cm³" value={yieldText} onChange={setYield} />
      <div className="buttons">
        <button type="submit" className="primary" disabled={!valid || !changed}>{mix ? 'Save changes' : 'Add mix'}</button>
        {mix
          ? <button type="button" onClick={remove} disabled={inUse > 0 || isLast}>Delete</button>
          : <button type="button" onClick={onDone}>Cancel</button>}
        {inUse > 0 && <span className="hint">Used by {inUse} saved {inUse === 1 ? 'mould' : 'moulds'}</span>}
      </div>
    </form>
  );
}

export function MixesPanel({ data, update }: { data: CeramicsData; update: UpdateData }) {
  const [adding, setAdding] = useState(false);
  return (
    <details>
      <summary>Plaster mixes</summary>
      <p className="hint">These start from the printed mouldmaking sheet. Replace them with your own test results. Saved moulds use the updated figures.</p>
      {data.plasterMixes.map(m => (
        // Keyed by the change date too, so the fields refresh after an import.
        <MixEditor key={m.id + m.modifiedAt} mix={m} update={update}
          inUse={data.moulds.filter(s => s.mixId === m.id).length} isLast={data.plasterMixes.length === 1} />
      ))}
      {adding ? <MixEditor update={update} onDone={() => setAdding(false)} /> : <button type="button" onClick={() => setAdding(true)}>Add a mix</button>}
    </details>
  );
}
