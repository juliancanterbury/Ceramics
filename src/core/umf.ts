import type { Ingredient } from './glaze.ts';

/** Weight of one mole of each oxide, in grams. */
const WEIGHT = {
  Li2O: 29.881, Na2O: 61.979, K2O: 94.196, MgO: 40.304, CaO: 56.077, SrO: 103.619, BaO: 153.326, ZnO: 81.379, PbO: 223.199,
  Al2O3: 101.961, B2O3: 69.619,
  SiO2: 60.084, TiO2: 79.866, ZrO2: 123.222, SnO2: 150.708, P2O5: 141.943,
  Fe2O3: 159.687, FeO: 71.844, MnO: 70.937, MnO2: 86.937, CoO: 74.932, Co3O4: 240.797, CuO: 79.545, Cr2O3: 151.989, NiO: 74.692,
  V2O5: 181.879, Bi2O3: 465.957, CeO2: 172.115, Er2O3: 382.515, Nd2O3: 336.482, Pr6O11: 1021.436,
} as const;

export type Oxide = keyof typeof WEIGHT;
export const OXIDES = Object.keys(WEIGHT) as Oxide[];
export const isOxide = (text: string): text is Oxide => Object.hasOwn(WEIGHT, text);

/** Percent by weight of each oxide in a raw material. What burns off in the kiln makes up the rest. */
export type Analysis = Partial<Record<Oxide, number>>;

export const FLUXES: Oxide[] = ['Li2O', 'Na2O', 'K2O', 'MgO', 'CaO', 'SrO', 'BaO', 'ZnO', 'PbO'];
export const STABILISERS: Oxide[] = ['Al2O3', 'B2O3'];
export const GLASS_FORMERS: Oxide[] = ['SiO2'];

export const analysisTotal = (analysis: Analysis) => Object.values(analysis).reduce((sum, n) => sum + n, 0);

/** Works out an analysis from moles of each oxide, plus the weight of what burns off. That is below zero for one that takes up oxygen. */
export function analysisFromFormula(moles: Analysis, burnsOff = 0): Analysis {
  const entries = Object.entries(moles) as [Oxide, number][];
  const total = entries.reduce((sum, [oxide, n]) => sum + n * WEIGHT[oxide], burnsOff);
  return Object.fromEntries(entries.map(([oxide, n]) => [oxide, (n * WEIGHT[oxide] * 100) / total]));
}

/** The same name however it was typed. */
export const materialKey = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

export interface Chemistry {
  /** Moles of each oxide for one mole of fluxes. */
  umf: Analysis;
  /** Percent by weight once fired. */
  percent: Analysis;
  /** Moles of silica to one of alumina. */
  silicaToAlumina: number;
}

/** Returns undefined if the recipe has no fluxes, as the formula is measured against them. */
export function calculateChemistry(ingredients: Ingredient[], analysisOf: (name: string) => Analysis | undefined): Chemistry | undefined {
  const weights: Analysis = {};
  for (const { name, amount } of ingredients) {
    for (const [oxide, percent] of Object.entries(analysisOf(name) ?? {}) as [Oxide, number][]) {
      weights[oxide] = (weights[oxide] ?? 0) + (amount * percent) / 100;
    }
  }
  const moles = (oxide: Oxide) => (weights[oxide] ?? 0) / WEIGHT[oxide];
  const fluxes = FLUXES.reduce((sum, oxide) => sum + moles(oxide), 0);
  if (fluxes === 0) return undefined;
  const total = analysisTotal(weights);
  const each = (value: (oxide: Oxide) => number): Analysis =>
    Object.fromEntries(OXIDES.filter(o => (weights[o] ?? 0) > 0).map(o => [o, value(o)]));
  return {
    umf: each(o => moles(o) / fluxes),
    percent: each(o => ((weights[o] ?? 0) * 100) / total),
    silicaToAlumina: moles('SiO2') / moles('Al2O3'),
  };
}
