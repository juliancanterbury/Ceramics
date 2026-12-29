import { describe, expect, it } from 'vitest';
import { readPastedRecipe } from './pasteRecipe.ts';

const top = 'Glaze\nRed\nPink\nTest pink\n#123456\n6-8\nOxidation\nTesting\nCreated 13 Sept 2023 · Updated 1 week ago\nSam Potter\n@sam\nFire to 1220\nRecipe\n';
const rest = '\nBatch Calculator\nAnalysis\nMaterial\tAmount\tSiO2\nSilica\t60.00\t60\nTotal\t103.02';
const base = [{ name: 'Silica', amount: 60 }, { name: 'Ferro Frit 3134', amount: 40 }];
const extras = [{ name: 'Tin Oxide', amount: 3 }, { name: 'Chrome Oxide', amount: 0.02 }];

describe('pasting a recipe', () => {
  it('reads a whole Glazy page', () => {
    const table = 'Material\tAmount\n\nSilica\n60.00\n\nFerro Frit 3134\n40.00\nTotal Base\t100.00\n\nTin Oxide\n3.00\n\nChrome Oxide\n0.02\nTotal\t103.02';
    expect(readPastedRecipe(top + table + rest)).toEqual({
      name: 'Test pink', firing: 'Cone 6-8, Oxidation', notes: 'Glazy recipe by Sam Potter: https://glazy.org/recipes/123456', base, extras,
    });
  });

  it('ignores the batch columns', () => {
    const table = 'Material\tAmount\tBatch\tBatch + Tare\nTare Weight\t250.00\t\t\nSilica\n\t60.00\t600.00\t850.00\nFerro Frit 3134\n\t40.00\t400.00\t650.00\n'
      + 'Total Base\t100.00\t1000.00\t\nTin Oxide\n\t3.00\t30.00\t280.00\nChrome Oxide\n\t0.02\t0.20\t250.20\nTotal\t103.02\t1030.20\t';
    expect(readPastedRecipe(table)).toMatchObject({ name: '', base, extras });
  });

  it('reads a plain list', () => {
    expect(readPastedRecipe('Silica 60\r\nFerro Frit 3134 40%\r\n+ Tin Oxide 3\r\n+ Chrome Oxide 0,02')).toMatchObject({ base, extras });
  });

  it.each(['', 'hello', 'https://glazy.org/recipes/346815/soft-silk-white'])('finds nothing in "%s"', text => {
    expect(readPastedRecipe(text)).toBeUndefined();
  });
});
