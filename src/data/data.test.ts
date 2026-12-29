import { describe, expect, it } from 'vitest';
import { defaultData } from './defaults.ts';
import { mergeData, newId, parseData, stamp } from './records.ts';
import { loadData, saveData, STORAGE_KEY } from './storage.ts';
import type { CeramicsData, SavedMould } from './types.ts';

const mould: SavedMould = stamp({
  name: 'Mug', shape: { kind: 'cylinder' as const, diameter: 12, height: 14 }, unit: 'cm' as const,
  modelCm3: 400, wastePercent: 10, mixId: 'plaster-1-1.3',
});
const withMould: CeramicsData = { ...defaultData(), moulds: [mould] };

function fakeStore(initial: Record<string, string> = {}) {
  const items = { ...initial };
  return { items, getItem: (k: string) => items[k] ?? null, setItem: (k: string, v: string) => { items[k] = v; } };
}

describe('backup files', () => {
  it('round-trips', () => expect(parseData(JSON.stringify(withMould))).toEqual(withMould));

  it.each([
    ['not json', 'nope'],
    ['another app', '{"a":1}'],
    ['newer version', JSON.stringify({ ...withMould, schemaVersion: 2 })],
    ['bad number', JSON.stringify({ ...withMould, moulds: [{ ...mould, modelCm3: '400' }] })],
    ['bad shape', JSON.stringify({ ...withMould, moulds: [{ ...mould, shape: { kind: 'box', height: 1 } }] })],
  ])('rejects %s', (_name, json) => expect(() => parseData(json)).toThrow());
});

describe('merging', () => {
  it('keeps the newer copy whichever way round', () => {
    const newer = { ...withMould, moulds: [{ ...mould, name: 'Big mug', modifiedAt: '2999-01-01T00:00:00.000Z' }] };
    expect(mergeData(withMould, newer).moulds).toEqual(newer.moulds);
    expect(mergeData(newer, withMould).moulds).toEqual(newer.moulds);
  });

  it('adds records it has not seen', () => {
    const merged = mergeData(withMould, { ...defaultData(), moulds: [{ ...mould, id: newId() }] });
    expect(merged.moulds).toHaveLength(2);
    expect(merged.plasterMixes).toHaveLength(2);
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
