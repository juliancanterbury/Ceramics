import { describe, expect, it } from 'vitest';
import { defaultPlasterMixes } from '../data/defaults.ts';
import { calculatePlasterMix, driedWeightG, mouldAround, mouldVolumeCm3, pieceFits, weighOut } from './plaster.ts';

// The printed "Clay & Ceramics Dept - Mouldmaking" sheet, page 2.
// Columns: volume cm³, water kg, plaster kg at 1:1.3, plaster kg at 1:1.4.
const SHEET: [number, number, number, number][] = [
  [740, 0.5, 0.65, 0.7],
  [1110, 0.75, 0.98, 1.05],
  [1480, 1, 1.3, 1.4],
  [2220, 1.5, 1.95, 2.1],
  [2950, 2, 2.6, 2.8],
  [3690, 2.5, 3.25, 3.5],
  [4430, 3, 3.9, 4.2],
  [5080, 3.5, 4.55, 4.9],
  [5820, 4, 5.2, 5.6],
  [6560, 4.5, 5.85, 6.3],
  [7300, 5, 6.5, 7],
  [8030, 5.5, 7.15, 7.7],
  [8770, 6, 7.8, 8.4],
];

const [mix13, mix14] = defaultPlasterMixes;

describe('against the printed sheet', () => {
  it.each(SHEET)('%i cm³ is within 2%% of the sheet', (volume, water, plaster13, plaster14) => {
    const a = weighOut(volume, mix13);
    const b = weighOut(volume, mix14);
    const within = (grams: number, kg: number) => expect(Math.abs(grams / 1000 / kg - 1)).toBeLessThan(0.02);
    within(a.waterG, water);
    within(a.plasterG, plaster13);
    within(b.waterG, water);
    within(b.plasterG, plaster14);
  });

  it('matches the first rows exactly', () => {
    expect(weighOut(740, mix13)).toEqual({ waterG: 500, plasterG: 650, totalG: 1150 });
    expect(weighOut(1110, mix13)).toEqual({ waterG: 750, plasterG: 980, totalG: 1730 });
    expect(weighOut(1480, mix14)).toEqual({ waterG: 1000, plasterG: 1400, totalG: 2400 });
  });
});

describe('mould volume', () => {
  it('gives the same box in every unit', () => {
    expect(mouldVolumeCm3({ kind: 'box', length: 20, width: 15, height: 10 }, 'cm')).toBeCloseTo(3000);
    expect(mouldVolumeCm3({ kind: 'box', length: 200, width: 150, height: 100 }, 'mm')).toBeCloseTo(3000);
    expect(mouldVolumeCm3({ kind: 'box', length: 1, width: 1, height: 1 }, 'in')).toBeCloseTo(16.387, 3);
  });

  it('handles a cylinder', () => {
    expect(mouldVolumeCm3({ kind: 'cylinder', diameter: 10, height: 10 }, 'cm')).toBeCloseTo(785.4, 1);
  });
});

describe('fitting a mould around a piece', () => {
  it('leaves the thickness on the sides and underneath, but not on top', () => {
    expect(mouldAround('box', 'cm', [80, 65.2, 90], 41, 3)).toEqual({ kind: 'box', length: 14, width: 12.6, height: 12 });
    expect(mouldAround('cylinder', 'mm', [80, 80, 90], 40, 30)).toEqual({ kind: 'cylinder', diameter: 140, height: 120 });
  });

  it('always fits what it was made for, and nothing much bigger', () => {
    for (const unit of ['mm', 'cm', 'in'] as const) {
      for (const kind of ['box', 'cylinder'] as const) {
        const tight = mouldAround(kind, unit, [80.3, 65.7, 91.1], 44.4, 0);
        expect(pieceFits(tight, unit, [80.3, 65.7, 91.1], 44.4)).toBe(true);
        expect(pieceFits(tight, unit, [80.3, 65.7, 94], 44.4)).toBe(false);
        expect(pieceFits(tight, unit, [84, 65.7, 91.1], 47)).toBe(false);
      }
    }
  });
});

describe('dried weight', () => {
  it('keeps the water that sets, about a fifth of the plaster again', () => {
    expect(driedWeightG(1480, mix13)).toBeCloseTo(1300 * 1.186, 0);
  });
});

describe('full calculation', () => {
  const input = {
    shape: { kind: 'box', length: 20, width: 15, height: 10 },
    unit: 'cm',
    modelCm3: 780,
    wastePercent: 0,
    mix: mix13,
  } as const;

  it('takes the model out of the mould', () => {
    expect(calculatePlasterMix(input)).toMatchObject({ mouldCm3: 3000, plasterCm3: 2220, waterG: 1500, plasterG: 1950 });
  });

  it('adds waste, rounding water up', () => {
    const result = calculatePlasterMix({ ...input, wastePercent: 10 });
    expect(result.plasterWithWasteCm3).toBeCloseTo(2442);
    expect(result).toMatchObject({ waterG: 1650, plasterG: 2150 });
    expect(calculatePlasterMix({ ...input, modelCm3: 779 }).waterG).toBe(1510);
  });

  it('rejects sizes that make no sense', () => {
    expect(() => calculatePlasterMix({ ...input, modelCm3: 3000 })).toThrow(/no room/);
    expect(() => calculatePlasterMix({ ...input, modelCm3: -1 })).toThrow(/negative/);
    expect(() => calculatePlasterMix({ ...input, wastePercent: NaN })).toThrow();
    expect(() => calculatePlasterMix({ ...input, shape: { ...input.shape, height: 0 } })).toThrow(/Height/);
  });
});
