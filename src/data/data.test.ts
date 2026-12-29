import { describe, expect, it } from 'vitest';
import { defaultData } from './defaults.ts';
import { deleteRecord, importData, newId, parseData, sorted, stamp } from './records.ts';
import { loadData, saveData, STORAGE_KEY } from './storage.ts';
import { readOnlineRecord, reconcile, type OnlineRecord } from './sync.ts';
import type { CeramicsData, SavedGlaze, SavedMaterial, SavedMould } from './types.ts';

const mould: SavedMould = stamp({
  name: 'Mug', shape: { kind: 'cylinder' as const, diameter: 12, height: 14 }, unit: 'cm' as const,
  modelCm3: 400, wastePercent: 10, mixId: 'plaster-1-1.3',
});
const glaze: SavedGlaze = stamp({
  name: 'White', firing: 'Cone 6', notes: '', base: [{ name: 'Silica', amount: 60 }, { name: 'Frit', amount: 40 }], extras: [{ name: 'Tin', amount: 3 }],
});
const material: SavedMaterial = stamp({ name: 'Frit', analysis: { SiO2: 50, B2O3: 20, CaO: 30 } });
const withMould: CeramicsData = { ...defaultData(), moulds: [mould] };

function fakeStore(initial: Record<string, string> = {}) {
  const items = { ...initial };
  return { items, getItem: (k: string) => items[k] ?? null, setItem: (k: string, v: string) => { items[k] = v; } };
}

describe('backup files', () => {
  it('round-trips', () => {
    const both = { ...withMould, glazes: [glaze], materials: [material] };
    expect(parseData(JSON.stringify(both))).toEqual(both);
  });

  it.each([
    ['not json', 'nope'],
    ['another app', '{"a":1}'],
    ['newer version', JSON.stringify({ ...withMould, schemaVersion: 2 })],
    ['bad number', JSON.stringify({ ...withMould, moulds: [{ ...mould, modelCm3: '400' }] })],
    ['bad 3D model', JSON.stringify({ ...withMould, moulds: [{ ...mould, model: { id: 'a/b' } }] })],
    ['bad glaze', JSON.stringify({ ...withMould, glazes: [{ ...glaze, base: [{ name: 'Silica', amount: -1 }] }] })],
    ['bad material', JSON.stringify({ ...withMould, materials: [{ ...material, analysis: { Gold: 5 } }] })],
    ['bad shape', JSON.stringify({ ...withMould, moulds: [{ ...mould, shape: { kind: 'box', height: 1 } }] })],
  ])('rejects %s', (_name, json) => expect(() => parseData(json)).toThrow());
});

const FUTURE = '2999-01-01T00:00:00.000Z';

describe('records', () => {
  it('reads data saved before deletions and glazes were kept', () => {
    const old = { schemaVersion: 1, plasterMixes: withMould.plasterMixes, moulds: withMould.moulds };
    expect(parseData(JSON.stringify(old))).toEqual(withMould);
  });

  it('counts an edit as newer even if the last one came from a fast clock', () => {
    const edited = stamp({ name: 'x' }, { id: mould.id, modifiedAt: FUTURE });
    expect(edited.id).toBe(mould.id);
    expect(edited.modifiedAt > FUTURE).toBe(true);
    expect(deleteRecord(withMould, { ...mould, modifiedAt: FUTURE }).deleted[0].modifiedAt > FUTURE).toBe(true);
  });

  it('rejects ids that would not work as document names', () => {
    expect(() => parseData(JSON.stringify({ ...withMould, moulds: [{ ...mould, id: 'a/b' }] }))).toThrow();
  });

  it('sorts the same way whatever the order', () => {
    const b = { ...mould, id: 'b', name: 'Bowl' };
    expect(sorted({ ...withMould, moulds: [mould, b] })).toEqual(sorted({ ...withMould, moulds: [b, mould] }));
  });
});

describe('importing a backup', () => {
  it('keeps the newer copy whichever way round', () => {
    const newer = { ...withMould, moulds: [{ ...mould, name: 'Big mug', modifiedAt: FUTURE }] };
    expect(importData(withMould, newer).moulds).toEqual(newer.moulds);
    expect(importData(newer, withMould).moulds).toEqual(newer.moulds);
  });

  it('adds records it has not seen', () => {
    const merged = importData(withMould, { ...defaultData(), moulds: [{ ...mould, id: newId() }] });
    expect(merged.moulds).toHaveLength(2);
    expect(merged.plasterMixes).toHaveLength(2);
  });

  it('brings back something deleted, but never deletes', () => {
    const gone = deleteRecord(withMould, mould);
    const restored = importData(gone, withMould);
    expect(restored.moulds).toHaveLength(1);
    expect(restored.deleted).toEqual([]);
    expect(restored.moulds[0].modifiedAt > gone.deleted[0].modifiedAt).toBe(true);
    expect(importData(withMould, gone).moulds).toEqual([mould]);
  });
});

/** A pretend online store, to sync several devices through. */
function pretendOnline() {
  const records = new Map<string, OnlineRecord>();
  return (device: CeramicsData): CeramicsData => {
    const { merged, toUpload } = reconcile(device, [...records.values()]);
    toUpload.forEach(r => records.set(r.record.id, readOnlineRecord(JSON.parse(JSON.stringify(r)))!));
    return merged;
  };
}

describe('syncing two devices', () => {
  it('copies moulds both ways, then settles', () => {
    const sync = pretendOnline();
    let ipad: CeramicsData = { ...defaultData(), moulds: [{ ...mould, id: 'bowl', name: 'Bowl' }] };
    let desktop = sync(withMould);
    ipad = sync(ipad);
    desktop = sync(desktop);
    expect(sorted(ipad)).toEqual(sorted(desktop));
    expect(ipad.moulds).toHaveLength(2);
    expect(sync(ipad)).toBe(ipad);
  });

  it('copies a glaze, its changes and its deletion', () => {
    const sync = pretendOnline();
    let desktop = sync({ ...defaultData(), glazes: [glaze] });
    let ipad = sync(defaultData());
    expect(ipad.glazes).toEqual([glaze]);
    const edited = stamp({ ...glaze, extras: [] }, glaze);
    ipad = sync({ ...ipad, glazes: [edited] });
    desktop = sync(desktop);
    expect(desktop.glazes).toEqual([edited]);
    sync(deleteRecord(desktop, edited));
    expect(sync(ipad).glazes).toEqual([]);
  });

  it('copies a material and its deletion', () => {
    const sync = pretendOnline();
    const desktop = sync({ ...defaultData(), materials: [material] });
    const ipad = sync(defaultData());
    expect(ipad.materials).toEqual([material]);
    sync(deleteRecord(desktop, material));
    expect(sync(ipad).materials).toEqual([]);
  });

  it('keeps the newest edit, even when the older one syncs last', () => {
    const sync = pretendOnline();
    sync(withMould);
    const older = { ...withMould, moulds: [{ ...mould, name: 'Older', modifiedAt: '2998-01-01T00:00:00.000Z' }] };
    const newer = { ...withMould, moulds: [{ ...mould, name: 'Newer', modifiedAt: FUTURE }] };
    sync(newer);
    expect(sync(older).moulds[0].name).toBe('Newer');
    expect(sync(withMould).moulds[0].name).toBe('Newer');
  });

  it('removes a deleted mould and a deleted starting mix everywhere', () => {
    const sync = pretendOnline();
    let desktop = sync(withMould);
    let ipad = sync(defaultData());
    expect(ipad.moulds).toHaveLength(1);
    desktop = sync(deleteRecord(deleteRecord(desktop, mould), desktop.plasterMixes[1]));
    ipad = sync(ipad);
    expect(ipad.moulds).toEqual([]);
    expect(ipad.plasterMixes).toHaveLength(1);
    expect(sync(defaultData()).plasterMixes).toHaveLength(1);
  });

  it('ignores records it does not understand', () => {
    expect(readOnlineRecord({ kind: 'glaze', record: mould })).toBeUndefined();
    expect(readOnlineRecord({ kind: 'mould', record: { ...mould, modelCm3: 'x' } })).toBeUndefined();
    expect(readOnlineRecord(null)).toBeUndefined();
  });
});

describe('storage', () => {
  it('starts with the sheet mixes and reloads what was saved', () => {
    const store = fakeStore();
    expect(loadData(store).data).toEqual(defaultData());
    saveData(withMould, store);
    expect(loadData(store)).toEqual({ data: withMould });
  });

  it('keeps a copy of data it cannot read', () => {
    const store = fakeStore({ [STORAGE_KEY]: 'garbage' });
    expect(loadData(store).problem).toMatch(/could not be read/);
    expect(Object.values(store.items)).toEqual(['garbage', 'garbage']);
  });
});
