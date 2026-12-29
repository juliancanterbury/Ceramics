import { analysisFromFormula as formula, materialKey, type Analysis } from './umf.ts';

export interface CommonMaterial {
  name: string;
  analysis: Analysis;
  /** Other names people use for it. */
  also?: string[];
}

const CO2 = 44.009;
const H2O = 18.015;
/** These take up oxygen in the kiln, so they end up heavier. */
const O = 15.999;

/**
 * Raw materials to choose from. Plain names use the textbook formula. Named products, mixed minerals and clays use typical
 * published figures, from Ferro's lead-free frit guide and digitalfire.com's reference pages. Batches vary, so the user's
 * own figures come first.
 */
export const COMMON_MATERIALS: { group: string; materials: CommonMaterial[] }[] = [
  {
    group: 'Silica and calcium',
    materials: [
      { name: 'Silica', also: ['quartz', 'flint'], analysis: { SiO2: 100 } },
      { name: 'Whiting', also: ['calcium carbonate'], analysis: formula({ CaO: 1 }, CO2) },
      { name: 'Wollastonite', analysis: formula({ CaO: 1, SiO2: 1 }) },
      { name: 'Dolomite', analysis: formula({ CaO: 1, MgO: 1 }, 2 * CO2) },
      { name: 'Talc', analysis: formula({ MgO: 3, SiO2: 4 }, H2O) },
      { name: 'Bone ash', analysis: { CaO: 55.82, P2O5: 42.39 } },
    ],
  },
  {
    group: 'Feldspars',
    materials: [
      { name: 'Potash feldspar', analysis: formula({ K2O: 1, Al2O3: 1, SiO2: 6 }) },
      { name: 'Soda feldspar', analysis: formula({ Na2O: 1, Al2O3: 1, SiO2: 6 }) },
      { name: 'Nepheline syenite', also: ['neph sye'], analysis: { CaO: 0.7, K2O: 4.6, Na2O: 9.8, Al2O3: 23.3, SiO2: 60.7, MgO: 0.1, Fe2O3: 0.1 } },
      { name: 'Custer feldspar', analysis: { SiO2: 67.6, Al2O3: 17.2, Fe2O3: 0.1, K2O: 10, Na2O: 4.5, CaO: 0.3 } },
      { name: 'G-200 feldspar', also: ['g200 feldspar'], analysis: { CaO: 0.8, MgO: 0.05, K2O: 10.8, Na2O: 3.1, Al2O3: 18.5, SiO2: 66.3, Fe2O3: 0.08 } },
      { name: 'Minspar 200', also: ['minspar'], analysis: { CaO: 1.5, K2O: 4.1, Na2O: 6.5, Al2O3: 18.2, SiO2: 68.8, Fe2O3: 0.07 } },
      { name: 'Cornwall stone', also: ['cornish stone'], analysis: { CaO: 1.81, K2O: 4.31, Na2O: 3.3, TiO2: 0.15, Al2O3: 16.33, SiO2: 73.76, Fe2O3: 0.2, MgO: 0.14 } },
      { name: 'Spodumene', analysis: formula({ Li2O: 1, Al2O3: 1, SiO2: 4 }) },
      { name: 'Petalite', analysis: formula({ Li2O: 1, Al2O3: 1, SiO2: 8 }) },
    ],
  },
  {
    group: 'Clays and alumina',
    materials: [
      { name: 'Kaolin', also: ['china clay'], analysis: formula({ Al2O3: 1, SiO2: 2 }, 2 * H2O) },
      { name: 'Calcined kaolin', analysis: formula({ Al2O3: 1, SiO2: 2 }) },
      { name: 'EPK', also: ['ep kaolin', 'edgar plastic kaolin'], analysis: { CaO: 0.18, K2O: 0.33, MgO: 0.1, Na2O: 0.06, TiO2: 0.37, Al2O3: 37.36, P2O5: 0.24, SiO2: 45.73, Fe2O3: 0.79 } },
      { name: 'Grolleg', also: ['grolleg kaolin'], analysis: { CaO: 0.1, K2O: 1.9, MgO: 0.3, Na2O: 0.1, TiO2: 0.03, Al2O3: 37, SiO2: 48, Fe2O3: 0.7 } },
      { name: 'Ball clay', analysis: { SiO2: 59, Al2O3: 25, TiO2: 1, Fe2O3: 1 } },
      { name: 'Ball clay FX', also: ['ball clay fx (ca1)'], analysis: { SiO2: 61.5, Al2O3: 25.1, Fe2O3: 1, CaO: 0.06, MgO: 0.77, TiO2: 1.27, Na2O: 0.16, K2O: 2.88 } },
      { name: 'OM4 ball clay', also: ['om4', 'om #4 ball clay', 'om#4 ball clay', 'om 4 ball clay'], analysis: { SiO2: 59.7, Al2O3: 26.3, TiO2: 2, Fe2O3: 1.3, K2O: 1.1, CaO: 0.2, MgO: 0.5, Na2O: 0.2 } },
      { name: 'Bentonite', analysis: { CaO: 1, Na2O: 3, MgO: 2, K2O: 1, Al2O3: 20, SiO2: 59, Fe2O3: 3.5 } },
      { name: 'Alumina', also: ['calcined alumina', 'alumina oxide'], analysis: { Al2O3: 100 } },
      { name: 'Alumina hydrate', analysis: formula({ Al2O3: 1 }, 3 * H2O) },
    ],
  },
  {
    group: 'Frits and borates',
    materials: [
      { name: 'Ferro Frit 3110', also: ['frit 3110'], analysis: { K2O: 2.3, Na2O: 15.3, CaO: 6.3, Al2O3: 3.7, B2O3: 2.6, SiO2: 69.8 } },
      { name: 'Ferro Frit 3124', also: ['frit 3124'], analysis: { K2O: 0.7, Na2O: 6.3, CaO: 14.1, Al2O3: 9.9, B2O3: 13.7, SiO2: 55.3 } },
      { name: 'Ferro Frit 3134', also: ['frit 3134'], analysis: { CaO: 19.51, Na2O: 10.14, Al2O3: 2, B2O3: 22.79, SiO2: 45.56 } },
      { name: 'Ferro Frit 3195', also: ['frit 3195'], analysis: { Na2O: 6, CaO: 11.2, Al2O3: 12.4, B2O3: 23, SiO2: 47.4 } },
      { name: 'Ferro Frit 3249', also: ['frit 3249'], analysis: { CaO: 3.5, MgO: 12.2, B2O3: 28.9, Al2O3: 13.3, SiO2: 42.1 } },
      { name: 'Ferro Frit 3269', also: ['frit 3269'], analysis: { K2O: 10, Na2O: 11.2, Al2O3: 12.8, B2O3: 17.1, SiO2: 48.9 } },
      { name: 'Gerstley borate', analysis: { CaO: 19.4, K2O: 0.4, MgO: 3.5, Na2O: 4, B2O3: 26.8, Al2O3: 1, SiO2: 14.8, Fe2O3: 0.4, P2O5: 0.1, TiO2: 0.1 } },
      { name: 'Gillespie borate', analysis: { SiO2: 11.8, B2O3: 24.5, Al2O3: 1.7, SrO: 0.45, Na2O: 3.77, MgO: 3.9, CaO: 23 } },
      { name: 'Colemanite', analysis: formula({ CaO: 2, B2O3: 3 }, 5 * H2O) },
      { name: 'Ulexite', analysis: formula({ Na2O: 1, CaO: 2, B2O3: 5 }, 16 * H2O) },
      { name: 'Borax', analysis: formula({ Na2O: 1, B2O3: 2 }, 10 * H2O) },
    ],
  },
  {
    group: 'Other fluxes',
    materials: [
      { name: 'Zinc oxide', also: ['zinc'], analysis: { ZnO: 100 } },
      { name: 'Magnesium carbonate', analysis: formula({ MgO: 1 }, CO2) },
      { name: 'Strontium carbonate', analysis: formula({ SrO: 1 }, CO2) },
      { name: 'Barium carbonate', analysis: formula({ BaO: 1 }, CO2) },
      { name: 'Lithium carbonate', analysis: formula({ Li2O: 1 }, CO2) },
      { name: 'Soda ash', also: ['sodium carbonate'], analysis: formula({ Na2O: 1 }, CO2) },
    ],
  },
  {
    group: 'Opacifiers',
    materials: [
      { name: 'Tin oxide', also: ['tin'], analysis: { SnO2: 100 } },
      { name: 'Zircopax', also: ['zirconium silicate', 'zircon'], analysis: formula({ ZrO2: 1, SiO2: 1 }) },
      { name: 'Titanium dioxide', also: ['titanium oxide'], analysis: { TiO2: 100 } },
    ],
  },
  {
    group: 'Colourants',
    materials: [
      { name: 'Red iron oxide', also: ['iron oxide', 'iron oxide red'], analysis: { Fe2O3: 100 } },
      { name: 'Black iron oxide', also: ['iron oxide black'], analysis: formula({ Fe2O3: 1.5 }, -0.5 * O) },
      { name: 'Yellow ochre', analysis: { CaO: 0.23, MgO: 0.06, Al2O3: 19.92, SiO2: 57.78, Fe2O3: 22.01 } },
      { name: 'Cobalt carbonate', analysis: formula({ CoO: 1 }, CO2) },
      { name: 'Cobalt oxide', analysis: { Co3O4: 100 } },
      { name: 'Copper carbonate', analysis: formula({ CuO: 2 }, CO2 + H2O) },
      { name: 'Copper oxide', also: ['black copper oxide'], analysis: { CuO: 100 } },
      { name: 'Chrome oxide', also: ['chromium oxide'], analysis: { Cr2O3: 100 } },
      { name: 'Manganese dioxide', analysis: { MnO2: 100 } },
      { name: 'Manganese carbonate', analysis: formula({ MnO: 1 }, CO2) },
      { name: 'Nickel oxide', analysis: { NiO: 100 } },
      { name: 'Rutile', analysis: { TiO2: 90, Fe2O3: 10 } },
      { name: 'Ilmenite', analysis: formula({ Fe2O3: 0.5, TiO2: 1 }, -0.5 * O) },
      { name: 'Vanadium pentoxide', analysis: { V2O5: 100 } },
    ],
  },
];

const byName = new Map(COMMON_MATERIALS.flatMap(g => g.materials).flatMap(m =>
  [m.name, ...(m.also ?? [])].map(name => [materialKey(name), m.analysis] as const)));

export const commonAnalysis = (name: string): Analysis | undefined => byName.get(materialKey(name));
