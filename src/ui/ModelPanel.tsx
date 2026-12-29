import { useEffect, useRef, useState } from 'react';
import { tip, turn } from '../core/mesh.ts';
import { mmPerLength, type LengthUnit } from '../core/plaster.ts';
import type { PieceModel } from '../data/types.ts';
import { isStl, loadPiece, measured, openModelFile, pieceVolumeCm3 } from '../model/pieces.ts';
import { NumberField } from './fields.tsx';
import { cm3, parseNumber } from './format.ts';

const FILE_UNITS = [[1, 'mm'], [10, 'cm'], [25.4, 'inches'], [1000, 'metres']] as const;
const USUAL_THICKNESS: Record<LengthUnit, string> = { mm: '30', cm: '3', in: '1.2' };

interface Props {
  model?: PieceModel;
  unit: LengthUnit;
  onChange: (model: PieceModel | undefined) => void;
  /** Sizes the mould box to leave this much plaster around the piece. */
  onFit: (model: PieceModel, thickness: number) => void;
  /** True while the mould box has no size, so a new model can size it straight away. */
  boxIsEmpty: boolean;
}

export function ModelPanel({ model, unit, onChange, onFit, boxIsEmpty }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [hasGaps, setHasGaps] = useState(false);
  const [thicknessText, setThickness] = useState<string>();
  const thickness = parseNumber(thicknessText ?? USUAL_THICKNESS[unit]);

  // Another mould may be opened while a big file is still being read.
  const shown = useRef(true);
  useEffect(() => { shown.current = true; return () => { shown.current = false; }; }, []);
  useEffect(() => setThickness(undefined), [unit]);

  const turned = model?.rotation.join();
  useEffect(() => {
    let ended = false;
    setHasGaps(false);
    if (model) loadPiece(model.id, model.rotation).then(p => { if (!ended) setHasGaps(p?.analysis.hasGaps ?? false); }, () => {});
    return () => { ended = true; };
  }, [model?.id, turned]);

  async function run(make: () => Promise<PieceModel>, isNew = false) {
    setBusy(true);
    setError(undefined);
    try {
      const next = await make();
      if (!shown.current) return;
      onChange(next);
      if (isNew && boxIsEmpty) onFit(next, Number(USUAL_THICKNESS[unit]));
    } catch (e) {
      if (shown.current) setError(e instanceof Error ? e.message : 'That model could not be read.');
    }
    setBusy(false);
  }

  const choose = (
    <>
      <button type="button" disabled={busy} onClick={() => fileInput.current?.click()}>{model ? 'Replace model' : 'Add a 3D model'}</button>
      <input ref={fileInput} type="file" hidden aria-label="3D model file" onChange={e => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        if (!/\.(stl|step|stp)$/i.test(file.name)) setError('Choose a STEP or STL file (.step, .stp or .stl).');
        else void run(() => openModelFile(file), true);
      }} />
    </>
  );
  const notes = (
    <>
      {busy && <p role="status">Measuring the model…</p>}
      {error && <p className="message error" role="alert">{error}</p>}
    </>
  );

  if (!model) {
    return (
      <div className="stack">
        <div className="buttons">{choose}<span className="hint">STEP or STL. Works out the volume for you.</span></div>
        {notes}
      </div>
    );
  }

  const size = model.sizeMm.map(s => Number((s / mmPerLength(unit)).toFixed(unit === 'mm' ? 0 : 1)));
  return (
    <div className="stack panel">
      <h2>{model.fileName}</h2>
      <dl className="breakdown">
        <div><dt>Size</dt><dd>{size.join(' × ')} {unit}</dd></div>
        <div><dt>Piece</dt><dd>{cm3(model.solidCm3)}</dd></div>
        <div><dt>Inside, filled to the rim</dt><dd>{model.fillInside ? cm3(model.insideCm3) : 'Not counted'}</dd></div>
        <div><dt><strong>Model volume</strong></dt><dd><strong>{cm3(pieceVolumeCm3(model))}</strong></dd></div>
      </dl>
      {hasGaps && <p className="message error">This model's surface has gaps, so its volume may be wrong. Export it again as a closed solid.</p>}
      <label className="tick">
        <input type="checkbox" checked={model.fillInside} onChange={e => onChange({ ...model, fillInside: e.target.checked })} />
        <span>Keep plaster out of the inside, as for slip casting</span>
      </label>
      <div className="buttons">
        <button type="button" disabled={busy} onClick={() => void run(() => measured({ ...model, rotation: tip(model.rotation) }))}>Tip over</button>
        <button type="button" disabled={busy} onClick={() => void run(() => measured({ ...model, rotation: turn(model.rotation) }))}>Turn</button>
        <span className="hint">The opening should face up.</span>
      </div>
      {isStl(model.fileName) && (
        <label className="field">
          <span className="field-label">The file was drawn in</span>
          <select value={model.mmPerUnit} disabled={busy} onChange={e => void run(() => measured({ ...model, mmPerUnit: Number(e.target.value) }))}>
            {FILE_UNITS.map(([mm, label]) => <option key={mm} value={mm}>{label}</option>)}
          </select>
          <span className="hint">STL files don't say. Check the size above looks right.</span>
        </label>
      )}
      <div className="save-row">
        <NumberField label="Plaster around it" suffix={unit} value={thicknessText ?? USUAL_THICKNESS[unit]} onChange={setThickness} />
        <button type="button" disabled={!(thickness > 0)} onClick={() => onFit(model, thickness)}>Size the mould box</button>
      </div>
      <div className="buttons">
        {choose}
        <button type="button" disabled={busy} onClick={() => { setError(undefined); onChange(undefined); }}>Remove model</button>
      </div>
      {notes}
    </div>
  );
}
