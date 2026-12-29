import { describe, expect, it } from 'vitest';
import { estimateLook, readFiring } from '../core/firedLook.ts';
import { calculateChemistry } from '../core/umf.ts';
import { readAnalysisTable, readTypedAnalysis, writeAnalysis } from './pasteAnalysis.ts';

// The figures from two Glazy recipes, which also give the answers to check against.
const white = `Analysis Table
UMF
Material	Amount	SiO2	Al2O3	B2O3	Na2O	K2O	CaO	TiO2	Fe2O3	LOI
Wollastonite	32.00	16.55	-	-	-	-	15.45	-	-	-
Silica	28.50	28.5	-	-	-	-	-	-	-	-
Ferro Frit 3134	15.60	7.11	0.31	3.56	1.58	-	3.04	-	-	-
Feldspath	11.40	7.47	2.11	-	0.33	1.35	0.05	-	0.07	0.03
KAOLIN B	9.00	4.41	3.29	-	-	0.05	0.01	0.01	0.05	1.15
Nepheline Syenite	3.50	1.94	0.86	-	0.28	0.31	0.04	-	-	-
Total	100.00	65.98	6.57	3.56	2.2	1.71	18.59	0.02	0.11	1.18
Total 100%	 	66.83	6.65	3.6	2.22	1.74	18.83	0.02	0.12	-`;
const pink = `Material	Amount	SiO2	Al2O3	B2O3	Na2O	K2O	CaO	TiO2	Cr2O3	Fe2O3	SnO2	LOI
Wollastonite	32.00	16.07	-	-	-	-	15	-	-	-	-	-
Silica	28.50	27.66	-	-	-	-	-	-	-	-	-	-
Ferro Frit 3134	15.60	6.9	0.3	3.45	1.54	-	2.95	-	-	-	-	-
Feldspath	11.40	7.25	2.05	-	0.32	1.31	0.04	-	-	0.06	-	0.03
KAOLIN B	9.00	4.28	3.19	-	-	0.05	0.01	0.01	-	0.04	-	1.12
Nepheline Syenite	3.50	1.88	0.84	-	0.28	0.3	0.04	-	-	-	-	-
Tin Oxide	3.00	-	-	-	-	-	-	-	-	-	2.91	-
Chrome Oxide	0.02	-	-	-	-	-	-	-	0.02	-	-	-
Total	103.02	64.04	6.38	3.45	2.13	1.66	18.04	0.02	0.02	0.11	2.91	1.15`;
const AMOUNTS = { Wollastonite: 32, Silica: 28.5, 'Ferro Frit 3134': 15.6, Feldspath: 11.4, 'KAOLIN B': 9, 'Nepheline Syenite': 3.5 };

function chemistry(text: string, amounts: Record<string, number>) {
  const materials = new Map(readAnalysisTable(text).map(m => [m.name, m.analysis]));
  expect([...materials.keys()]).toEqual(Object.keys(amounts));
  return calculateChemistry(Object.entries(amounts).map(([name, amount]) => ({ name, amount })), name => materials.get(name))!;
}

describe('analysis tables', () => {
  it.each([['plain', white, AMOUNTS], ['with colourants', pink, { ...AMOUNTS, 'Tin Oxide': 3, 'Chrome Oxide': 0.02 }]])('gives the UMF Glazy does: %s', (_name, text, amounts) => {
    const { umf, silicaToAlumina } = chemistry(text, amounts);
    const wanted = { SiO2: 2.85, Al2O3: 0.17, B2O3: 0.13, Na2O: 0.09, K2O: 0.05, CaO: 0.86 };
    for (const [oxide, value] of Object.entries(wanted)) expect(Math.abs(umf[oxide as 'SiO2']! - value)).toBeLessThan(0.01);
    expect(Math.abs(silicaToAlumina - 17.05)).toBeLessThan(0.1);
  });

  it('describes them much as their author does', () => {
    const firing = readFiring('Cone 6-7, Oxidation');
    expect(estimateLook(chemistry(white, AMOUNTS), firing)).toMatchObject({
      surface: { result: 'Satin to semi-gloss' }, opacity: { result: 'Semi-opaque' }, colour: { result: 'White to off-white' },
    });
    expect(estimateLook(chemistry(pink, { ...AMOUNTS, 'Tin Oxide': 3, 'Chrome Oxide': 0.02 }), firing).colour.result).toBe('Pink');
  });

  it('works back to each material', () => {
    const [wollastonite, , frit] = readAnalysisTable(pink);
    expect(wollastonite.analysis.SiO2).toBeCloseTo(51.7, 0);
    expect(frit.analysis.B2O3).toBeCloseTo(22.8, 0);
    expect(readAnalysisTable(pink).at(-1)!.analysis).toEqual({ Cr2O3: 100 });
  });

  it('reads a material page, and cells split over lines', () => {
    const page = 'Material\tSiO2\tAl2O3\tB2O3\tNa2O\tCaO\tLOI\nFerro Frit 3134\t45.56\t2\t22.79\t10.14\t19.51\t-\nTotal\t45.56\t2\t22.79\t10.14\t19.51\t-';
    const wanted = [{ name: 'Ferro Frit 3134', analysis: { SiO2: 45.56, Al2O3: 2, B2O3: 22.79, Na2O: 10.14, CaO: 19.51 } }];
    expect(readAnalysisTable(page)).toEqual(wanted);
    expect(readAnalysisTable(page.replaceAll('\t', '\n'))).toEqual(wanted);
  });

  it('ignores a table that was only partly copied', () => {
    expect(readAnalysisTable(white.slice(0, white.indexOf('Total')))).toEqual([]);
    expect(readAnalysisTable(white.slice(0, white.indexOf('KAOLIN')))).toEqual([]);
  });

  it('finds nothing where there is none', () => expect(readAnalysisTable('Material\tAmount\nSilica\t60')).toEqual([]));
});

describe('typed analysis', () => {
  it('reads and writes', () => {
    const analysis = { Al2O3: 2, SiO2: 45.6 };
    expect(readTypedAnalysis('sio2: 45,6%, Al₂O₃ 2; LOI 1')).toEqual(analysis);
    expect(readTypedAnalysis(writeAnalysis(analysis))).toEqual(analysis);
  });
  it.each(['', 'SiO2', 'Gold 5', 'SiO2 80, CaO 40'])('refuses "%s"', text => expect(() => readTypedAnalysis(text)).toThrow());
});
