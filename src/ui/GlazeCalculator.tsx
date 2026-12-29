import { useEffect, useMemo, useRef, useState } from 'react';
import { COMMON_MATERIALS } from '../core/commonMaterials.ts';
import { calculateGlazeBatch, totalOf, type Ingredient, type WeighedIngredient } from '../core/glaze.ts';
import { materialKey } from '../core/umf.ts';
import { addMaterials, analysisFinder } from '../data/materials.ts';
import { readAnalysisTable } from '../data/pasteAnalysis.ts';
import { readPastedRecipe } from '../data/pasteRecipe.ts';
import { deleteRecord, stamp, upsert } from '../data/records.ts';
import type { CeramicsData, SavedGlaze, SavedMaterial } from '../data/types.ts';
import { Choice, NumberField } from './fields.tsx';
import { grams, parseNumber } from './format.ts';
import { GlazeChemistry } from './GlazeChemistry.tsx';
import { MaterialsPanel } from './MaterialsPanel.tsx';
import type { UpdateData } from './useCeramicsData.ts';

/** An ingredient as typed. */
interface Row { name: string; amount: string }

interface Form { name: string; firing: string; notes: string; base: Row[]; extras: Row[] }

const BLANK: Row = { name: '', amount: '' };
const EMPTY: Form = { name: '', firing: '', notes: '', base: [BLANK, BLANK, BLANK, BLANK], extras: [] };

const toRows = (list: Ingredient[]): Row[] => list.map(i => ({ name: i.name, amount: String(i.amount) }));

function formFrom({ name, firing, notes, base, extras }: Omit<SavedGlaze, 'id' | 'modifiedAt'>): Form {
  return { name, firing, notes, base: toRows(base), extras: toRows(extras) };
}

const isBlank = (row: Row) => row.name.trim() === '' && row.amount.trim() === '';

/** Leaves out blank rows. Returns undefined if any other row is unfinished. */
function readRows(rows: Row[]): Ingredient[] | undefined {
  const list = rows.filter(r => !isBlank(r)).map(r => ({ name: r.name.trim(), amount: parseNumber(r.amount) }));
  return list.every(i => i.name !== '' && Number.isFinite(i.amount) && i.amount > 0) ? list : undefined;
}

const roundedTotal = (list: Ingredient[]) => Number(totalOf(list).toFixed(2));

const TYPE_OWN = '+';

interface Group { group: string; names: string[] }

/** What the dropdowns offer: the user's own materials, then the common ones they haven't got their own figures for. */
function materialGroups(own: SavedMaterial[]): Group[] {
  const ownKeys = new Set(own.map(m => materialKey(m.name)));
  return [
    { group: 'Your materials', names: own.map(m => m.name) },
    ...COMMON_MATERIALS.map(g => ({ group: g.group, names: g.materials.map(m => m.name).filter(n => !ownKeys.has(materialKey(n))) })),
  ].filter(g => g.names.length > 0);
}

const forColour = (g: Group) => (g.group === 'Colourants' || g.group === 'Opacifiers' ? 0 : 1);

interface RowsProps { title: string; addLabel: string; groups: Group[]; rows: Row[]; onChange: (rows: Row[]) => void; hint?: string }

function IngredientRows({ title, addLabel, groups, rows, onChange, hint }: RowsProps) {
  const list = useRef<HTMLFieldSetElement>(null);
  /** The box to go to once a new row is on the page. */
  const goTo = useRef<string>(undefined);
  useEffect(() => {
    if (goTo.current) list.current?.querySelector<HTMLInputElement>(`[aria-label="${goTo.current}"]`)?.focus();
    goTo.current = undefined;
  }, [rows]);

  /** Uses the first blank row, or a new one. */
  function add(choice: string) {
    const row = choice === TYPE_OWN ? BLANK : { name: choice, amount: '' };
    const blank = rows.findIndex(isBlank);
    const at = blank === -1 ? rows.length : blank;
    goTo.current = `${title}: ${choice === TYPE_OWN ? 'ingredient' : 'amount'} ${at + 1}`;
    onChange(blank === -1 ? [...rows, row] : rows.map((r, i) => (i === at ? { ...row } : r)));
  }

  const change = (at: number, part: Partial<Row>) => onChange(rows.map((r, i) => (i === at ? { ...r, ...part } : r)));
  return (
    <fieldset className="ingredients" ref={list}>
      <legend className="field-label">{title}</legend>
      {rows.map((row, i) => (
        <div className="ingredient" key={i}>
          <input type="text" autoComplete="off" aria-label={`${title}: ingredient ${i + 1}`} placeholder="Ingredient" value={row.name} onChange={e => change(i, { name: e.target.value })} />
          <span className="input-wrap">
            <input type="text" inputMode="decimal" autoComplete="off" aria-label={`${title}: amount ${i + 1}`} value={row.amount} onChange={e => change(i, { amount: e.target.value })} />
            <span className="suffix">%</span>
          </span>
          <button type="button" aria-label={`Remove ${row.name.trim() || `ingredient ${i + 1}`}`} onClick={() => onChange(rows.filter((_, n) => n !== i))}>×</button>
        </div>
      ))}
      <div className="buttons">
        <select aria-label={addLabel} value="" onChange={e => { if (e.target.value) add(e.target.value); }}>
          <option value="">{addLabel}</option>
          <option value={TYPE_OWN}>Type a name</option>
          {groups.map(g => (
            <optgroup key={g.group} label={g.group}>
              {g.names.map(n => <option key={n} value={n}>{n}</option>)}
            </optgroup>
          ))}
        </select>
        {hint && <span className="hint">{hint}</span>}
      </div>
    </fieldset>
  );
}

function PastePanel({ onRecipe }: { onRecipe: (form: Form, text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [failed, setFailed] = useState(false);

  function read() {
    const recipe = readPastedRecipe(text);
    setFailed(!recipe);
    if (!recipe) return;
    onRecipe(formFrom(recipe), text);
    setText('');
    setOpen(false);
  }

  if (!open) return <div className="buttons"><button type="button" onClick={() => setOpen(true)}>Paste a recipe</button></div>;
  return (
    <div className="panel stack">
      <label className="field">
        <span className="field-label">Recipe text</span>
        <textarea rows={5} value={text} onChange={e => setText(e.target.value)} />
        <span className="hint">On a Glazy recipe page, select all, copy, and paste it here. A plain list with an ingredient and its amount on each line works too.</span>
      </label>
      {failed && <p className="message error" role="alert">No ingredients found. Paste the text of the page, not its link.</p>}
      <div className="buttons">
        <button type="button" className="primary" disabled={!text.trim()} onClick={read}>Fill in recipe</button>
        <button type="button" onClick={() => { setOpen(false); setFailed(false); }}>Cancel</button>
      </div>
    </div>
  );
}

export function GlazeCalculator({ data, update }: { data: CeramicsData; update: UpdateData }) {
  const [form, setForm] = useState(EMPTY);
  /** The saved glaze in the form, as it was when opened. */
  const [opened, setOpened] = useState<SavedGlaze>();
  /** What pasting did to the materials. */
  const [note, setNote] = useState<string>();
  const [batch, setBatch] = useState('1000');
  const [container, setContainer] = useState('');
  const [weighing, setWeighing] = useState<'separate' | 'together'>('separate');
  const set = <K extends keyof Form>(key: K) => (value: Form[K]) => setForm(f => ({ ...f, [key]: value }));

  const openGlaze = data.glazes.find(g => g.id === opened?.id);
  const isEdited = !!opened && JSON.stringify(form) !== JSON.stringify(formFrom(opened));

  // When another device changes the open glaze, show the change, unless there are unsaved edits here.
  useEffect(() => {
    if (openGlaze && opened && openGlaze.modifiedAt !== opened.modifiedAt && !isEdited) show(openGlaze);
  }, [openGlaze]);

  const base = readRows(form.base);
  const extras = readRows(form.extras);
  const recipe = base && extras && base.length > 0 ? { base, extras } : undefined;
  const batchG = parseNumber(batch);
  const containerG = container.trim() === '' ? 0 : parseNumber(container);

  let problem: string | undefined;
  if (!base || !extras) problem = 'Each ingredient needs a name and an amount above zero.';
  else if (!recipe) problem = 'Enter a recipe to see how much to weigh out.';
  else if (!(batchG > 0 && Number.isFinite(batchG))) problem = 'Enter a batch size above zero.';
  else if (!(containerG >= 0 && Number.isFinite(containerG))) problem = 'The empty container weight must be a number.';
  const result = recipe && !problem ? calculateGlazeBatch({ ...recipe, batchG, containerG, together: weighing === 'together' }) : undefined;
  const showScale = weighing === 'together' || containerG > 0;

  const groups = useMemo(() => materialGroups(data.materials), [data.materials]);
  const colourFirst = useMemo(() => [...groups].sort((a, b) => forColour(a) - forColour(b)), [groups]);
  const analysisOf = useMemo(() => analysisFinder(data.materials), [data.materials]);

  function show(glaze: SavedGlaze) {
    setForm(formFrom(glaze));
    setOpened(glaze);
  }

  function startNew(next: Form) {
    setForm(next);
    setOpened(undefined);
    setNote(undefined);
  }

  function fillIn(next: Form, text: string) {
    startNew(next);
    const pasted = readAnalysisTable(text);
    const { added, kept } = addMaterials(data, pasted);
    if (added.length > 0 && !update(d => addMaterials(d, pasted).data)) return;
    const parts = [
      added.length > 0 && `Added to your materials: ${added.join(', ')}.`,
      kept.length > 0 && `Your own figures were kept for ${kept.join(', ')}, which differ from this page.`,
    ].filter(p => p !== false);
    setNote(parts.length > 0 ? parts.join(' ') : undefined);
  }

  function save(previous?: SavedGlaze) {
    if (!recipe) return;
    const record = stamp({ name: form.name.trim(), firing: form.firing.trim(), notes: form.notes.trim(), ...recipe }, previous);
    if (update(d => ({ ...d, glazes: upsert(d.glazes, record) }))) show(record);
  }

  function remove(glaze: SavedGlaze) {
    if (!window.confirm(`Delete "${glaze.name}"? This can't be undone.`)) return;
    update(d => deleteRecord(d, glaze));
  }

  const line = (item: WeighedIngredient, i: number) => (
    <tr key={i}>
      <th scope="row">{item.name}</th>
      <td className="grams">{grams(item.grams)}</td>
      {showScale && <td>{grams(item.scaleG)}</td>}
    </tr>
  );

  const canSave = !!recipe && form.name.trim() !== '';
  return (
    <>
      <div className="calculator">
        <section aria-label="Recipe">
          <PastePanel onRecipe={fillIn} />
          {note && <p className="message" role="status">{note}</p>}
          <IngredientRows title="Base recipe" addLabel="Add an ingredient" groups={groups} rows={form.base} onChange={set('base')}
            hint={base && base.length > 0 ? `Adds up to ${roundedTotal(base)}%` : undefined} />
          <IngredientRows title="Added on top" addLabel="Add a colourant" groups={colourFirst} rows={form.extras} onChange={set('extras')}
            hint={form.extras.length === 0 ? 'Oxides, stains and opacifiers' : undefined} />
        </section>

        <section className="result" aria-label="Weigh out">
          <h2>Weigh out</h2>
          <div className="pair">
            <NumberField label="Batch size" suffix="g" value={batch} onChange={setBatch} />
            <NumberField label="Empty container" suffix="g" value={container} onChange={setContainer} />
          </div>
          <Choice label="Weighing" value={weighing} onChange={setWeighing} options={[['separate', 'One at a time'], ['together', 'All in one bucket']]} />
          {result ? (
            <table className="weigh-list">
              <thead><tr><th scope="col">Dry ingredient</th><th scope="col">Grams</th>{showScale && <th scope="col">Scale reads</th>}</tr></thead>
              <tbody>
                {result.base.map(line)}
                {result.extras.length > 0 && <tr className="total"><th scope="row">Base total</th><td>{grams(batchG)}</td>{showScale && <td />}</tr>}
                {result.extras.map(line)}
                <tr className="total"><th scope="row">Total</th><td>{grams(result.totalG)}</td>{showScale && <td />}</tr>
              </tbody>
            </table>
          ) : <p>{problem}</p>}
          <p className="hint">Batch size is the dry weight of the base recipe, without water.</p>
        </section>
      </div>

      {recipe && <GlazeChemistry {...recipe} firing={form.firing} analysisOf={analysisOf} />}

      <section>
        <h2>Saved glazes</h2>
        <form className="stack" onSubmit={e => { e.preventDefault(); if (canSave) save(openGlaze); }}>
          <div className="pair">
            <label className="field">
              <span className="field-label">Glaze name</span>
              <input type="text" value={form.name} onChange={e => set('name')(e.target.value)} />
            </label>
            <label className="field">
              <span className="field-label">Firing</span>
              <input type="text" placeholder="Cone 6, oxidation" value={form.firing} onChange={e => set('firing')(e.target.value)} />
            </label>
          </div>
          <label className="field">
            <span className="field-label">Notes</span>
            <textarea rows={3} value={form.notes} onChange={e => set('notes')(e.target.value)} />
          </label>
          <div className="buttons">
            <button type="submit" className="primary" disabled={!canSave}>{openGlaze ? 'Save changes' : 'Save glaze'}</button>
            {openGlaze && <button type="button" disabled={!canSave} onClick={() => save()}>Save as new</button>}
            {openGlaze && <button type="button" onClick={() => startNew(EMPTY)}>Start a new glaze</button>}
          </div>
        </form>
        {data.glazes.length === 0 ? <p className="hint">Name a glaze and save it to use it again.</p> : (
          <ul className="list">
            {data.glazes.map(g => (
              <li key={g.id}>
                <span>{g.name}{g.firing && <span className="hint"> {g.firing}</span>}{g.id === opened?.id && <span className="hint"> (open)</span>}</span>
                <button type="button" onClick={() => { show(g); setNote(undefined); window.scrollTo({ top: 0 }); }} aria-label={`Open ${g.name}`}>Open</button>
                <button type="button" onClick={() => remove(g)} aria-label={`Delete ${g.name}`}>Delete</button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <MaterialsPanel data={data} update={update} />
    </>
  );
}
