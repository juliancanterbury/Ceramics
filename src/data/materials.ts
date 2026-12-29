import { commonAnalysis } from '../core/commonMaterials.ts';
import { materialKey, OXIDES, type Analysis } from '../core/umf.ts';
import type { PastedMaterial } from './pasteAnalysis.ts';
import { stamp } from './records.ts';
import type { CeramicsData, SavedMaterial } from './types.ts';

/** Finds a material by name: the user's own first, then the common ones. */
export function analysisFinder(materials: SavedMaterial[]): (name: string) => Analysis | undefined {
  const own = new Map(materials.map(m => [materialKey(m.name), m.analysis]));
  return name => own.get(materialKey(name)) ?? commonAnalysis(name);
}

/** Copied figures are rounded, so small differences mean nothing. */
const isClose = (a: Analysis, b: Analysis) => OXIDES.every(o => Math.abs((a[o] ?? 0) - (b[o] ?? 0)) <= 2);

/** Adds materials that aren't known yet. Ones already saved are kept as they are, as other glazes use them. */
export function addMaterials(data: CeramicsData, pasted: PastedMaterial[]): { data: CeramicsData; added: string[]; kept: string[] } {
  const materials = [...data.materials];
  const added: string[] = [];
  const kept: string[] = [];
  for (const { name, analysis } of pasted) {
    const own = materials.find(m => materialKey(m.name) === materialKey(name));
    const known = own?.analysis ?? commonAnalysis(name);
    if (known && isClose(known, analysis)) continue;
    if (own) {
      kept.push(name);
    } else {
      materials.push(stamp({ name, analysis }));
      added.push(name);
    }
  }
  return { data: added.length > 0 ? { ...data, materials } : data, added, kept };
}
