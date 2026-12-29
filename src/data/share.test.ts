import { describe, expect, it } from 'vitest';
import { addCopy, readShared, sharedIdIn, shareLink, type SharedMould } from './share.ts';
import type { CeramicsData } from './types.ts';

const at = '2026-01-01T00:00:00.000Z';
const shared: SharedMould = {
  mould: { id: 'abc123', modifiedAt: at, name: 'Cup', shape: { kind: 'box', length: 15, width: 15, height: 12 }, unit: 'cm', modelCm3: 400, wastePercent: 10, mixId: 'theirs' },
  mix: { id: 'theirs', modifiedAt: at, name: 'Studio', plasterPerWater: 1.35, yieldCm3PerLitre: 1490 },
};
const empty: CeramicsData = { schemaVersion: 1, plasterMixes: [], moulds: [], glazes: [], materials: [], deleted: [] };

describe('share links', () => {
  it('carry the id to the other end', () => {
    const link = shareLink('https://example.com/Ceramics/#old', 'abc123');
    expect(link).toBe('https://example.com/Ceramics/#share=abc123');
    expect(sharedIdIn(new URL(link).hash)).toBe('abc123');
  });
  it('ignore anything that is not an id', () => {
    for (const hash of ['', '#', '#share=', '#share=a/b', '#share=../users']) expect(sharedIdIn(hash)).toBeUndefined();
  });
});

describe('a shared mould', () => {
  it('is read back, and refused if damaged', () => {
    expect(readShared({ ...shared, owner: 'someone', parts: 0 })).toEqual(shared);
    expect(readShared({ mould: shared.mould })).toBeUndefined();
    expect(readShared(undefined)).toBeUndefined();
  });
  it('keeps the view it was shared with, unless that is damaged', () => {
    const view = { shown: 'both', cut: 'side', through: 'mould', position: 70, angle: { from: [1, 0, 0.5], distance: 0.8, shift: [0, 0, 0] } };
    expect(readShared({ ...shared, view })).toEqual({ ...shared, view });
    for (const bad of [{ ...view, cut: 'up' }, { ...view, position: 101 }, { ...view, angle: { ...view.angle, from: [0, 0, 0] } }, 'x']) {
      expect(readShared({ ...shared, view: bad })).toEqual(shared);
    }
  });
  it('is saved as a new mould that brings its mix along', () => {
    const { data, copy } = addCopy(empty, shared);
    expect(copy.id).not.toBe('abc123');
    expect(data.moulds).toEqual([copy]);
    expect(data.plasterMixes).toHaveLength(1);
    expect(data.plasterMixes[0]).toMatchObject({ id: copy.mixId, plasterPerWater: 1.35 });
  });
  it('uses a mix you already have if it is the same', () => {
    const mine = { ...shared.mix, id: 'mine', name: 'My name for it' };
    const { data, copy } = addCopy({ ...empty, plasterMixes: [mine] }, shared);
    expect(data.plasterMixes).toEqual([mine]);
    expect(copy.mixId).toBe('mine');
  });
});
