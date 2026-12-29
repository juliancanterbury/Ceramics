import { expect, it } from 'vitest';
import { defaultData } from './defaults.ts';
import { addMaterials, analysisFinder } from './materials.ts';

it('adds new materials, leaves out textbook ones and never replaces saved ones', () => {
  const frit = { name: 'Frit 1', analysis: { SiO2: 50, CaO: 50 } };
  const first = addMaterials(defaultData(), [frit, { name: 'Silica', analysis: { SiO2: 99.9 } }]);
  expect(first).toMatchObject({ added: ['Frit 1'], kept: [] });
  expect(addMaterials(first.data, [frit]).data).toBe(first.data);
  const again = addMaterials(first.data, [{ name: 'frit  1', analysis: { SiO2: 70, CaO: 30 } }]);
  expect(again).toMatchObject({ added: [], kept: ['frit  1'] });
  const find = analysisFinder(again.data.materials);
  expect(find('FRIT 1')).toEqual(frit.analysis);
  expect(find('silica')).toEqual({ SiO2: 100 });
  expect(find('mystery')).toBeUndefined();
});
