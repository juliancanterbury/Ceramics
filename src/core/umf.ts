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

/** Works out an analysis from moles of each oxide, plus the weight of what burns off. */
function fromFormula(moles: Analysis, burnsOff = 0): Analysis {
  const entries = Object.entries(moles) as [Oxide, number][];
  const total = entries.reduce((sum, [oxide, n]) => sum + n * WEIGHT[oxide], burnsOff);
  return Object.fromEntries(entries.map(([oxide, n]) => [oxide, (n * WEIGHT[oxide] * 100) / total]));
}

const CO2 = 44.009;
const H2O = 18.015;

/** Textbook formulas, for materials nobody has entered. Real clays and feldspars vary, so the user's own figures come first. */
const STANDARD: [names: string[], analysis: Analysis][] = [
  [['silica', 'quartz', 'flint'], { SiO2: 100 }],
  [['whiting', 'calcium carbonate'], fromFormula({ CaO: 1 }, CO2)],
  [['wollastonite'], fromFormula({ CaO: 1, SiO2: 1 })],
  [['dolomite'], fromFormula({ CaO: 1, MgO: 1 }, 2 * CO2)],
  [['talc'], fromFormula({ MgO: 3, SiO2: 4 }, H2O)],
  [['kaolin', 'china clay'], fromFormula({ Al2O3: 1, SiO2: 2 }, 2 * H2O)],
  [['potash feldspar'], fromFormula({ K2O: 1, Al2O3: 1, SiO2: 6 })],
  [['soda feldspar'], fromFormula({ Na2O: 1, Al2O3: 1, SiO2: 6 })],
  [['spodumene'], fromFormula({ Li2O: 1, Al2O3: 1, SiO2: 4 })],
  [['alumina'], { Al2O3: 100 }],
  [['alumina hydrate'], fromFormula({ Al2O3: 1 }, 3 * H2O)],
  [['magnesium carbonate'], fromFormula({ MgO: 1 }, CO2)],
  [['strontium carbonate'], fromFormula({ SrO: 1 }, CO2)],
  [['barium carbonate'], fromFormula({ BaO: 1 }, CO2)],
  [['lithium carbonate'], fromFormula({ Li2O: 1 }, CO2)],
  [['zinc oxide', 'zinc'], { ZnO: 100 }],
  [['tin oxide', 'tin'], { SnO2: 100 }],
  [['titanium dioxide', 'titanium oxide'], { TiO2: 100 }],
  [['zircopax', 'zirconium silicate', 'zircon'], fromFormula({ ZrO2: 1, SiO2: 1 })],
  [['red iron oxide', 'iron oxide', 'iron oxide red'], { Fe2O3: 100 }],
  [['cobalt carbonate'], fromFormula({ CoO: 1 }, CO2)],
  [['cobalt oxide'], { Co3O4: 100 }],
  [['copper oxide', 'black copper oxide'], { CuO: 100 }],
  [['copper carbonate'], fromFormula({ CuO: 2 }, CO2 + H2O)],
  [['chrome oxide', 'chromium oxide'], { Cr2O3: 100 }],
  [['manganese dioxide'], { MnO2: 100 }],
  [['nickel oxide'], { NiO: 100 }],
];

/** The same name however it was typed. */
export const materialKey = (name: string) => name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();

const standardByName = new Map(STANDARD.flatMap(([names, analysis]) => names.map(n => [n, analysis] as const)));
export const standardAnalysis = (name: string): Analysis | undefined => standardByName.get(materialKey(name));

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
