import { useState } from 'react';
import { materialKey } from '../core/umf.ts';
import { readAnalysisTable, readTypedAnalysis, writeAnalysis } from '../data/pasteAnalysis.ts';
import { deleteRecord, stamp, upsert } from '../data/records.ts';
import type { CeramicsData, SavedMaterial } from '../data/types.ts';
import type { UpdateData } from './useCeramicsData.ts';

interface EditorProps { material?: SavedMaterial; data: CeramicsData; update: UpdateData; onDone: () => void }

function MaterialEditor({ material, data, update, onDone }: EditorProps) {
  const [name, setName] = useState(material?.name ?? '');
  const [text, setText] = useState(material ? writeAnalysis(material.analysis) : '');
  const [error, setError] = useState<string>();

  /** A pasted Glazy page is swapped for the figures in it. */
  function type(value: string) {
    setError(undefined);
    const pasted = readAnalysisTable(value);
    if (pasted.length !== 1) {
      setText(value);
      return;
    }
    setText(writeAnalysis(pasted[0].analysis));
    if (!name.trim()) setName(pasted[0].name);
  }

  function save() {
    try {
      const analysis = readTypedAnalysis(text);
      if (data.materials.some(m => m.id !== material?.id && materialKey(m.name) === materialKey(name))) {
        throw new Error('You already have a material with that name.');
      }
      const record = stamp({ name: name.trim(), analysis }, material);
      if (update(d => ({ ...d, materials: upsert(d.materials, record) }))) onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That could not be read.');
    }
  }

  return (
    <form className="panel stack" onSubmit={e => { e.preventDefault(); save(); }}>
      <label className="field">
        <span className="field-label">Material name</span>
        <input type="text" value={name} onChange={e => setName(e.target.value)} />
        <span className="hint">Spelt the same as in your recipes.</span>
      </label>
      <label className="field">
        <span className="field-label">Analysis, percent by weight</span>
        <textarea rows={3} placeholder="SiO2 46.5, Al2O3 2, B2O3 23" value={text} onChange={e => type(e.target.value)} />
        <span className="hint">From the supplier's data sheet, or paste the whole of the material's page from Glazy.</span>
      </label>
      {error && <p className="message error" role="alert">{error}</p>}
      <div className="buttons">
        <button type="submit" className="primary" disabled={!name.trim() || !text.trim()}>Save material</button>
        <button type="button" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}

export function MaterialsPanel({ data, update }: { data: CeramicsData; update: UpdateData }) {
  /** The id of the material being changed, or 'new'. */
  const [editing, setEditing] = useState<string>();
  const done = () => setEditing(undefined);

  function remove(material: SavedMaterial) {
    if (!window.confirm(`Delete the material "${material.name}"? Glazes that use it keep their recipe but lose their chemistry. This can't be undone.`)) return;
    update(d => deleteRecord(d, material));
  }

  return (
    <details>
      <summary>Materials</summary>
      <p className="hint">What your materials are made of, for the chemistry. Pasting a whole Glazy recipe page adds its materials here. Common ones are built in, with typical figures. To use your supplier's instead, add a material here with the same name.</p>
      {data.materials.length > 0 && (
        <ul className="list">
          {data.materials.map(m => (editing === m.id ? (
            <li key={m.id}><MaterialEditor material={m} data={data} update={update} onDone={done} /></li>
          ) : (
            <li key={m.id}>
              <span>{m.name}<span className="hint"> {writeAnalysis(m.analysis)}</span></span>
              <button type="button" onClick={() => setEditing(m.id)} aria-label={`Edit ${m.name}`}>Edit</button>
              <button type="button" onClick={() => remove(m)} aria-label={`Delete ${m.name}`}>Delete</button>
            </li>
          )))}
        </ul>
      )}
      {editing === 'new'
        ? <MaterialEditor data={data} update={update} onDone={done} />
        : <button type="button" onClick={() => setEditing('new')}>Add a material</button>}
    </details>
  );
}
