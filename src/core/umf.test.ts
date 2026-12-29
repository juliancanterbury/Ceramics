import { describe, expect, it } from 'vitest';
import { commonAnalysis } from './commonMaterials.ts';
import { estimateLook, readFiring } from './firedLook.ts';
import { calculateChemistry } from './umf.ts';

const recipe = (parts: Record<string, number>) => Object.entries(parts).map(([name, amount]) => ({ name, amount }));
const chemistry = (parts: Record<string, number>) => calculateChemistry(recipe(parts), commonAnalysis)!;
const look = (parts: Record<string, number>, firing: string) => estimateLook(chemistry(parts), readFiring(firing));

describe('chemistry', () => {
  it('works out textbook formulas', () => {
    expect(commonAnalysis(' Whiting ')!.CaO).toBeCloseTo(56.03, 1);
    expect(commonAnalysis('kaolin')!.Al2O3).toBeCloseTo(39.5, 1);
    expect(commonAnalysis('Copper Carbonate')!.CuO).toBeCloseTo(71.95, 1);
  });

  it('gives one of fluxes in all', () => {
    const { umf } = chemistry({ 'potash feldspar': 40, silica: 30, whiting: 20, kaolin: 10 });
    expect(umf.K2O! + umf.CaO!).toBeCloseTo(1, 9);
    expect(umf.K2O).toBeCloseTo(0.264, 2);
    expect(umf.Al2O3).toBeCloseTo(0.407, 2);
    expect(umf.SiO2).toBeCloseTo(3.7, 1);
  });

  it('has no formula without fluxes', () => expect(calculateChemistry(recipe({ silica: 100 }), commonAnalysis)).toBeUndefined());
});

describe('firing', () => {
  it.each([
    ['Cone 6-7, Oxidation', 1222, false], ['cone 10 reduction', 1285, true], ['c04', 1063, false], ['△6', 1222, false], ['6', 1222, false],
    ['1220°C', 1220, false], ['', undefined, false], ['Oxidation', undefined, false],
  ])('reads "%s"', (text, celsius, reduction) => {
    const firing = readFiring(text);
    expect(firing.celsius).toBe(celsius);
    expect(firing.reduction).toBe(reduction);
  });
});

describe('fired look', () => {
  const leach = { 'potash feldspar': 40, silica: 30, whiting: 20, kaolin: 10 };

  it('calls the classic cone 10 lime glaze clear and glossy', () => {
    expect(look(leach, 'cone 10')).toMatchObject({ surface: { result: 'Glossy' }, opacity: { result: 'Transparent' }, colour: { result: 'Clear' } });
  });

  it('warns that it will not melt at a low temperature', () => expect(look(leach, 'cone 04').surface.result).toBe('Dry or rough'));

  it('knows iron: celadon, then amber, then tenmoku', () => {
    expect(look({ ...leach, 'red iron oxide': 1 }, 'cone 10 reduction').colour.result).toBe('Pale blue-green');
    expect(look({ ...leach, 'red iron oxide': 3 }, 'cone 10 oxidation').colour.result).toBe('Honey to amber');
    expect(look({ ...leach, 'red iron oxide': 9 }, 'cone 10 reduction')).toMatchObject({ opacity: { result: 'Opaque' }, colour: { result: 'Dark brown to black' } });
  });

  it('knows cobalt, copper and chrome with tin', () => {
    expect(look({ ...leach, 'cobalt carbonate': 1 }, 'cone 10').colour.result).toBe('Strong blue');
    expect(look({ ...leach, 'copper carbonate': 2 }, 'cone 10').colour.result).toBe('Green');
    expect(look({ ...leach, 'copper carbonate': 1 }, 'cone 10 reduction').colour.result).toMatch(/^Red/);
    expect(look({ ...leach, 'tin oxide': 5, 'chrome oxide': 0.1 }, 'cone 10').colour.result).toBe('Pink');
    expect(look({ ...leach, 'chrome oxide': 1 }, 'cone 10').colour.result).toBe('Green');
  });

  it('knows opacifiers', () => {
    expect(look({ ...leach, zircopax: 12 }, 'cone 10')).toMatchObject({ opacity: { result: 'Opaque' }, colour: { result: 'White' } });
  });

  it('knows a high-alumina and a magnesium matt', () => {
    expect(look({ 'potash feldspar': 45, kaolin: 30, whiting: 25 }, 'cone 10').surface.result).toBe('Matt');
    expect(look({ 'potash feldspar': 40, kaolin: 20, dolomite: 20, silica: 15, whiting: 5 }, 'cone 10').surface.result).toMatch(/matt/i);
  });
});
