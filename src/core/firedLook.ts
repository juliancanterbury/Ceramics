import type { Chemistry, Oxide } from './umf.ts';

/** Rules of thumb from glaze chemistry. They point a test tile in the right direction and can't replace it. */

export interface Estimate { result: string; why: string }

export interface FiredLook {
  surface: Estimate;
  opacity: Estimate;
  colour: Estimate;
  /** Things to look out for when testing. */
  watch: string[];
}

/** Roughly what each Orton cone reaches, in °C. */
const CONES: Record<string, number> = {
  '010': 900, '09': 920, '08': 945, '07': 980, '06': 998, '05': 1031, '04': 1063, '03': 1086, '02': 1102, '01': 1119,
  1: 1137, 2: 1142, 3: 1152, 4: 1162, 5: 1186, 6: 1222, 7: 1239, 8: 1249, 9: 1260, 10: 1285, 11: 1294, 12: 1306,
};

export interface Firing { celsius?: number; reduction: boolean }

/** Reads what was typed, such as "Cone 6-7, oxidation" or "1220°C". A range counts as its lower end. */
export function readFiring(text: string): Firing {
  const degrees = /\b(\d{3,4})\s*°?\s*C\b/i.exec(text);
  const cone = /(?:cone|\bc|△|\^)\s*(0?\d{1,2})(?!\d)/i.exec(text) ?? /^\s*(0?\d{1,2})(?!\d)/.exec(text);
  const celsius = degrees ? Number(degrees[1]) : cone ? CONES[cone[1]] : undefined;
  return { ...(celsius !== undefined && { celsius }), reduction: /reduc/i.test(text) && !/oxid/i.test(text) };
}

/** Boron needed for a good melt, for one of fluxes: none at cone 10, about 0.15 at cone 6 and 0.5 at cone 04. */
const boronNeeded = (celsius: number) => Math.max(0, ((1285 - celsius) / 63) * 0.15);

export function estimateLook({ umf, percent, silicaToAlumina }: Chemistry, { celsius, reduction }: Firing): FiredLook {
  const mol = (oxide: Oxide) => umf[oxide] ?? 0;
  const pct = (...oxides: Oxide[]) => oxides.reduce((sum, o) => sum + (percent[o] ?? 0), 0);
  const alkalis = mol('Na2O') + mol('K2O') + mol('Li2O');
  const alumina = mol('Al2O3');
  const boron = mol('B2O3');
  const needed = celsius === undefined ? 0 : boronNeeded(celsius);
  // Zinc, lithium, lead and plenty of soda or potash help a glaze melt with less boron.
  const melting = boron + 0.2 * mol('ZnO') + 0.3 * (mol('Li2O') + mol('PbO')) + 0.3 * Math.max(0, alkalis - 0.25);

  const surface = ((): Estimate & { crystals?: boolean } => {
    if (needed > 0.1 && melting < needed / 2) return { result: 'Dry or rough', why: 'there is little boron for this temperature, so it may not melt fully', crystals: true };
    if (silicaToAlumina < 5) return { result: 'Matt', why: 'there is a lot of alumina for the silica', crystals: true };
    if (mol('MgO') >= 0.3 && silicaToAlumina < 8) return { result: 'Silky matt', why: 'it is high in magnesium', crystals: true };
    if (mol('BaO') + mol('SrO') >= 0.3 && boron < 0.3) return { result: 'Satin to matt', why: 'it is high in barium or strontium', crystals: true };
    if (mol('ZnO') >= 0.35 && alumina < 0.25) return { result: 'Glossy, perhaps with crystals', why: 'it is high in zinc with little alumina' };
    if (mol('CaO') >= 0.7 && alumina < 0.25 && boron < 0.3) {
      return { result: 'Satin to semi-gloss', why: 'lots of calcium with little alumina can grow fine crystals, more so with a slow cool', crystals: true };
    }
    if (silicaToAlumina < 6.5) return { result: 'Satin', why: 'the alumina is fairly high for the silica' };
    if (pct('TiO2') >= 5) return { result: 'Satin, perhaps mottled', why: 'it is high in titanium', crystals: true };
    return { result: 'Glossy', why: 'there is plenty of silica for the alumina' };
  })();

  const iron = pct('Fe2O3', 'FeO');
  const opacifier = pct('ZrO2') / 6 + pct('SnO2') / 5 + pct('TiO2') / 8;
  const opacity: Estimate =
    opacifier >= 0.9 ? { result: 'Opaque', why: 'it has plenty of tin, zircon or titanium' }
      : iron >= 7 ? { result: 'Opaque', why: 'this much iron is too dark to see through' }
        : opacifier >= 0.35 ? { result: 'Semi-opaque', why: 'it has some tin, zircon or titanium' }
          : surface.crystals ? { result: 'Semi-opaque', why: 'that kind of surface scatters light' }
            : { result: 'Transparent', why: 'there is little in it to block light' };

  const watch: string[] = [];
  if (celsius !== undefined && (boron > needed + 0.3 || alumina < 0.2)) watch.push('It could run where it is thick, so protect the kiln shelf.');
  if (alkalis >= 0.3 && mol('SiO2') < 4) watch.push('It may craze (fine cracks), because it is high in soda, potash or lithia.');
  if (alumina < 0.25 || mol('SiO2') < 2) watch.push('It may not stand up to acidic food. Leave a tile in vinegar overnight before using it on tableware.');
  if (mol('PbO') > 0 || mol('BaO') > 0) watch.push('It contains lead or barium. Have it tested for leaching before using it on tableware.');

  return {
    surface: { result: surface.result, why: surface.why },
    opacity,
    colour: estimateColour(),
    watch,
  };

  function estimateColour(): Estimate {
    const cobalt = pct('CoO', 'Co3O4');
    const chrome = pct('Cr2O3');
    const copper = pct('CuO');
    const manganese = pct('MnO', 'MnO2');
    const found: Estimate[] = [];
    const add = (result: string, why: string) => found.push({ result, why });

    if (cobalt >= 0.05) add(`${cobalt >= 2 ? 'very dark blue' : cobalt >= 0.4 ? 'strong blue' : 'light blue'}${mol('MgO') >= 0.3 ? ', leaning purple' : ''}`, 'cobalt');
    if (chrome >= 0.01 && chrome < 0.5 && pct('SnO2') >= 2 && mol('CaO') >= 0.5 && mol('ZnO') < 0.05) add('pink', 'a trace of chrome with tin and calcium');
    else if (chrome >= 0.05) add(mol('ZnO') >= 0.1 ? 'brown' : 'green', mol('ZnO') >= 0.1 ? 'chrome with zinc' : 'chrome');
    if (copper >= 0.2) {
      if (reduction) add('red, or patchy red and green', 'copper in reduction');
      else if (alkalis >= 0.5) add('turquoise', 'copper with plenty of soda or potash');
      else add(copper >= 3 ? 'dark green' : 'green', 'copper');
    }
    if (manganese >= 0.7) add(alkalis >= 0.5 ? 'purple' : 'brown', 'manganese');
    if (pct('NiO') >= 0.4) add('greyish brown or green', 'nickel');
    if (pct('V2O5') >= 2 || pct('Pr6O11') >= 2) add('yellow', 'vanadium or praseodymium');
    if (iron >= 7) add(iron >= 11 ? 'rusty brown' : 'dark brown to black', 'a lot of iron');
    else if (iron >= 4) add(reduction ? 'dark olive to brown' : 'brown', 'iron');
    else if (iron >= 1.5) add(reduction ? 'green to olive' : 'honey to amber', 'iron');
    else if (iron >= 0.5) add(reduction ? 'pale blue-green' : 'cream to straw', reduction ? 'a little iron in reduction' : 'a little iron');

    const capital = (text: string) => text[0].toUpperCase() + text.slice(1);
    if (found.length === 0) {
      return opacity.result === 'Transparent'
        ? { result: 'Clear', why: 'there is no colourant, so the clay shows through' }
        : { result: opacity.result === 'Opaque' ? 'White' : 'White to off-white', why: 'there is no colourant. Dark clay will show through where it is thin' };
    }
    if (found.length === 1) return { result: capital(found[0].result), why: `it contains ${found[0].why}` };
    return {
      result: `A mix of ${found.map(f => f.result).join(' + ')}`,
      why: `it contains ${found.map(f => f.why).join(', ')}. Mixed colourants usually come out darker and duller`,
    };
  }
}
