import { describe, expect, it } from 'vitest';
import { COMMON_MATERIALS, commonAnalysis } from './commonMaterials.ts';
import { analysisTotal, isOxide, materialKey } from './umf.ts';

const all = COMMON_MATERIALS.flatMap(g => g.materials);

describe('common materials', () => {
  it.each(all)('$name has a sensible analysis', ({ analysis }) => {
    expect(Object.keys(analysis).every(isOxide)).toBe(true);
    expect(Object.values(analysis).every(n => n > 0)).toBe(true);
    // Iron that takes up oxygen can go over 100. Lithium carbonate is the lowest, at 40% lithia.
    expect(analysisTotal(analysis)).toBeGreaterThan(40);
    expect(analysisTotal(analysis)).toBeLessThan(106);
  });

  it('never uses a name twice', () => {
    const names = all.flatMap(m => [m.name, ...(m.also ?? [])]).map(materialKey);
    expect(new Set(names).size).toBe(names.length);
  });

  it('matches known figures', () => {
    expect(commonAnalysis('Colemanite')!.B2O3).toBeCloseTo(50.8, 1);
    expect(commonAnalysis('ulexite')!.B2O3).toBeCloseTo(42.95, 1);
    expect(commonAnalysis('borax')!.B2O3).toBeCloseTo(36.5, 1);
    expect(commonAnalysis('Black iron oxide')!.Fe2O3).toBeCloseTo(103.45, 1);
    expect(commonAnalysis('ilmenite')!.TiO2).toBeCloseTo(52.6, 1);
    expect(commonAnalysis('Frit 3134')).toBe(commonAnalysis('ferro frit 3134'));
  });
});
