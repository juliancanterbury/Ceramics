import type { CeramicsData, PlasterMix } from './types.ts';

// Fixed ids and an old date: the same mix matches up across devices, and any edit counts as newer than the default.
const NEVER_EDITED = '2000-01-01T00:00:00.000Z';

/** From the printed mouldmaking sheet, which uses the same volumes for both ratios. */
export const defaultPlasterMixes: [PlasterMix, PlasterMix] = [
  { id: 'plaster-1-1.3', modifiedAt: NEVER_EDITED, name: 'Sheet table B', plasterPerWater: 1.3, yieldCm3PerLitre: 1480 },
  { id: 'plaster-1-1.4', modifiedAt: NEVER_EDITED, name: 'Sheet table A', plasterPerWater: 1.4, yieldCm3PerLitre: 1480 },
];

export function defaultData(): CeramicsData {
  return { schemaVersion: 1, plasterMixes: structuredClone(defaultPlasterMixes), moulds: [], glazes: [], materials: [], deleted: [] };
}
