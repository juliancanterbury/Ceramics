import { useEffect, useState } from 'react';
import { calculatePlasterMix, CalculationError, mouldAround, pieceFits, type LengthUnit, type MouldShape, type PlasterMixResult } from '../core/plaster.ts';
import { deleteRecord, stamp, upsert } from '../data/records.ts';
import type { CeramicsData, PieceModel, SavedMould } from '../data/types.ts';
import { keepPiece, pieceVolumeCm3 } from '../model/pieces.ts';
import { Choice, NumberField } from './fields.tsx';
import { cm3, kilos, parseNumber } from './format.ts';
import { ModelPanel } from './ModelPanel.tsx';
import { MouldView } from './MouldView.tsx';
import type { UpdateData } from './useCeramicsData.ts';

/** What is typed in the form, as text so half-typed numbers are left alone. */
interface Form {
  kind: MouldShape['kind'];
  unit: LengthUnit;
  length: string;
  width: string;
  diameter: string;
  height: string;
  /** Typed in by hand. Not used while there is a 3D model. */
  modelCm3: string;
  model?: PieceModel;
  wastePercent: string;
  mixId: string;
}

const EMPTY: Omit<Form, 'mixId'> = {
  kind: 'box', unit: 'cm', length: '', width: '', diameter: '', height: '', modelCm3: '', wastePercent: '10',
};

function shapeFrom(form: Form): MouldShape {
  const height = parseNumber(form.height);
  return form.kind === 'box'
    ? { kind: 'box', length: parseNumber(form.length), width: parseNumber(form.width), height }
    : { kind: 'cylinder', diameter: parseNumber(form.diameter), height };
}

// A blank model or waste field means none.
const orZero = (text: string) => (text.trim() === '' ? 0 : parseNumber(text));

const modelCm3Of = (form: Form) => (form.model ? pieceVolumeCm3(form.model) : orZero(form.modelCm3));

function formFrom(mould: SavedMould): Form {
  const { shape } = mould;
  return {
    ...EMPTY,
    kind: shape.kind,
    unit: mould.unit,
    height: String(shape.height),
    ...(shape.kind === 'box' ? { length: String(shape.length), width: String(shape.width) } : { diameter: String(shape.diameter) }),
    modelCm3: mould.model ? '' : String(mould.modelCm3),
    model: mould.model,
    wastePercent: String(mould.wastePercent),
    mixId: mould.mixId,
  };
}

export function PlasterCalculator({ data, update }: { data: CeramicsData; update: UpdateData }) {
  const [form, setForm] = useState<Form>(() => ({ ...EMPTY, mixId: data.plasterMixes[0]?.id ?? '' }));
  const [name, setName] = useState('');
  /** The saved mould in the form, as it was when opened. */
  const [opened, setOpened] = useState<SavedMould>();
  /** Goes up each time a saved mould is opened. */
  const [visit, setVisit] = useState(0);
  const [saveError, setSaveError] = useState<string>();
  const set = <K extends keyof Form>(key: K) => (value: Form[K]) => setForm(f => ({ ...f, [key]: value }));

  const mix = data.plasterMixes.find(m => m.id === form.mixId);
  const openMould = data.moulds.find(m => m.id === opened?.id);

  // When another device changes the open mould, show the change, unless there are unsaved edits here.
  useEffect(() => {
    if (!openMould || !opened || openMould.modifiedAt === opened.modifiedAt) return;
    if (name === opened.name && JSON.stringify(form) === JSON.stringify(formFrom(opened))) show(openMould);
  }, [openMould]);

  const sizes = form.kind === 'box' ? [form.length, form.width, form.height] : [form.diameter, form.height];

  let result: PlasterMixResult | undefined;
  let message = 'Enter the mould box size to see how much to weigh out.';
  let isError = false;
  if (!mix) {
    message = 'Choose a plaster mix.';
  } else if (sizes.every(s => s.trim() !== '')) {
    try {
      result = calculatePlasterMix({
        shape: shapeFrom(form), unit: form.unit, modelCm3: modelCm3Of(form), wastePercent: orZero(form.wastePercent), mix,
      });
      if (form.model && !pieceFits(shapeFrom(form), form.unit, form.model.sizeMm, form.model.radiusMm)) {
        throw new CalculationError('The piece sticks out of the mould box. Make the box bigger, or use "Size the mould box".');
      }
    } catch (e) {
      if (!(e instanceof CalculationError)) throw e;
      result = undefined;
      message = e.message;
      isError = true;
    }
  }

  function show(mould: SavedMould) {
    setForm(formFrom(mould));
    setName(mould.name);
    setOpened(mould);
  }

  function fit(model: PieceModel, thickness: number) {
    setForm(f => {
      const s = mouldAround(f.kind, f.unit, model.sizeMm, model.radiusMm, thickness);
      return {
        ...f,
        height: String(s.height),
        ...(s.kind === 'box' ? { length: String(s.length), width: String(s.width) } : { diameter: String(s.diameter) }),
      };
    });
  }

  async function save(previous?: SavedMould) {
    setSaveError(undefined);
    try {
      if (form.model) await keepPiece(form.model.id);
    } catch {
      setSaveError('The 3D model could not be saved: this browser\'s storage is full or blocked.');
      return;
    }
    const record = stamp({
      name: name.trim(), shape: shapeFrom(form), unit: form.unit,
      modelCm3: modelCm3Of(form), wastePercent: orZero(form.wastePercent), mixId: form.mixId,
      // Left out altogether when there is none, because the online database refuses undefined values.
      ...(form.model && { model: form.model }),
    }, previous);
    if (update(d => ({ ...d, moulds: upsert(d.moulds, record) }))) show(record);
  }

  function open(mould: SavedMould) {
    show(mould);
    setVisit(n => n + 1);
    setSaveError(undefined);
    window.scrollTo({ top: 0 });
  }

  function remove(mould: SavedMould) {
    if (!window.confirm(`Delete "${mould.name}"? This can't be undone.`)) return;
    update(d => deleteRecord(d, mould));
  }

  return (
    <>
      <div className="calculator">
        <section aria-label="Mould size">
          <div className="pair">
            <Choice label="Mould shape" value={form.kind} onChange={set('kind')} options={[['box', 'Box'], ['cylinder', 'Cylinder']]} />
            <Choice label="Measured in" value={form.unit} onChange={set('unit')} options={[['mm', 'mm'], ['cm', 'cm'], ['in', 'in']]} />
          </div>
          <div className="sizes">
            {form.kind === 'box' ? (
              <>
                <NumberField label="Length" suffix={form.unit} value={form.length} onChange={set('length')} />
                <NumberField label="Width" suffix={form.unit} value={form.width} onChange={set('width')} />
              </>
            ) : (
              <NumberField label="Diameter" suffix={form.unit} value={form.diameter} onChange={set('diameter')} />
            )}
            <NumberField label="Height" suffix={form.unit} value={form.height} onChange={set('height')} />
          </div>
          <p className="hint">Inside measurements, with height as the depth of plaster you will pour.</p>
          <ModelPanel key={visit} model={form.model} unit={form.unit} onChange={set('model')} onFit={fit} boxIsEmpty={sizes.every(s => s.trim() === '')} />
          <div className="pair">
            {!form.model && <NumberField label="Model volume" suffix="cm³" value={form.modelCm3} onChange={set('modelCm3')} hint="The part of the model inside this pour. 1 cm³ is 1 mL." />}
            <NumberField label="Extra for waste" suffix="%" value={form.wastePercent} onChange={set('wastePercent')} />
          </div>
          <label className="field">
            <span className="field-label">Plaster mix</span>
            <select value={mix ? form.mixId : ''} onChange={e => set('mixId')(e.target.value)}>
              {!mix && <option value="">Choose a mix</option>}
              {data.plasterMixes.map(m => <option key={m.id} value={m.id}>1 water : {m.plasterPerWater} plaster ({m.name})</option>)}
            </select>
          </label>
        </section>

        <section className="result" aria-label="Weigh out" aria-live="polite">
          <h2>Weigh out</h2>
          {result ? (
            <>
              <dl className="weights">
                <div><dt>Water</dt><dd>{kilos(result.waterG)} <small>L</small></dd></div>
                <div><dt>Dry plaster</dt><dd>{kilos(result.plasterG)} <small>kg</small></dd></div>
              </dl>
              <dl className="breakdown">
                <div><dt>Total weight</dt><dd>{kilos(result.totalG)} kg</dd></div>
                <div><dt>Mould once dried out</dt><dd>about {kilos(result.driedMouldG)} kg</dd></div>
                <div><dt>Mould box</dt><dd>{cm3(result.mouldCm3)}</dd></div>
                <div><dt>Plaster to fill it</dt><dd>{cm3(result.plasterCm3)}</dd></div>
                <div><dt>With waste</dt><dd>{cm3(result.plasterWithWasteCm3)}</dd></div>
              </dl>
            </>
          ) : <p className={isError ? 'error-text' : undefined}>{message}</p>}
        </section>
      </div>

      {form.model && <MouldView model={form.model} shape={result && shapeFrom(form)} unit={form.unit} />}

      <section>
        <h2>Saved moulds</h2>
        <form className="save-row" onSubmit={e => { e.preventDefault(); void save(openMould); }}>
          <label className="field">
            <span className="field-label">Mould name</span>
            <input type="text" value={name} onChange={e => setName(e.target.value)} />
          </label>
          <button type="submit" className="primary" disabled={!result || !name.trim()}>{openMould ? 'Save changes' : 'Save mould'}</button>
          {openMould && <button type="button" disabled={!result || !name.trim()} onClick={() => void save()}>Save as new</button>}
        </form>
        {saveError && <p className="message error" role="alert">{saveError}</p>}
        {data.moulds.length === 0 ? <p className="hint">Name a mould and save it to use its sizes again.</p> : (
          <ul className="list">
            {data.moulds.map(m => (
              <li key={m.id}>
                <span>{m.name}{m.id === opened?.id && <span className="hint"> (open)</span>}</span>
                <button type="button" onClick={() => open(m)} aria-label={`Open ${m.name}`}>Open</button>
                <button type="button" onClick={() => remove(m)} aria-label={`Delete ${m.name}`}>Delete</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
