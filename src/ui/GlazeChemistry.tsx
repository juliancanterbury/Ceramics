import { estimateLook, readFiring, type Estimate } from '../core/firedLook.ts';
import type { Ingredient } from '../core/glaze.ts';
import { calculateChemistry, FLUXES, GLASS_FORMERS, OXIDES, STABILISERS, type Analysis, type Oxide } from '../core/umf.ts';

const GROUPS: [string, Oxide[]][] = [
  ['Fluxes', FLUXES],
  ['Stabilisers', STABILISERS],
  ['Glass former', GLASS_FORMERS],
  ['Colour and opacity', OXIDES.filter(o => ![...FLUXES, ...STABILISERS, ...GLASS_FORMERS].includes(o))],
];

const amount = (n: number) => (n < 0.005 ? 'trace' : n.toFixed(2));

interface Props {
  base: Ingredient[];
  extras: Ingredient[];
  firing: string;
  analysisOf: (name: string) => Analysis | undefined;
}

export function GlazeChemistry({ base, extras, firing, analysisOf }: Props) {
  const unknown = (list: Ingredient[]) => [...new Set(list.map(i => i.name).filter(name => !analysisOf(name)))];
  const missing = unknown(base);
  const missingExtras = unknown(extras);
  if (missing.length > 0) {
    return (
      <section>
        <h2>Chemistry and likely look</h2>
        <p>The app doesn't know what {missing.join(', ')} {missing.length === 1 ? 'is' : 'are'} made of. Paste the recipe's whole Glazy page, or add {missing.length === 1 ? 'it' : 'them'} under Materials below, with the same name.</p>
      </section>
    );
  }
  const chemistry = calculateChemistry([...base, ...extras], analysisOf);
  if (!chemistry) {
    return (
      <section>
        <h2>Chemistry and likely look</h2>
        <p>This recipe has nothing in it to make it melt, so there is no formula to show.</p>
      </section>
    );
  }

  const kiln = readFiring(firing);
  const look = estimateLook(chemistry, kiln);
  const row = (label: string, { result, why }: Estimate) => (
    <div><dt>{label}</dt><dd><strong>{result}</strong><span className="hint">Because {why}.</span></dd></div>
  );
  const { umf, silicaToAlumina } = chemistry;
  return (
    <section>
      <h2>Chemistry and likely look</h2>
      {missingExtras.length > 0 && <p className="message">Leaves out {missingExtras.join(', ')}, because the app doesn't know what {missingExtras.length === 1 ? 'it is' : 'they are'} made of.</p>}
      <div className="chemistry">
        <div className="panel stack">
          <h3>Likely look</h3>
          <dl className="look">
            {row('Surface', look.surface)}
            {row('Opacity', look.opacity)}
            {missingExtras.length === 0 && row('Colour', look.colour)}
          </dl>
          {look.watch.length > 0 && <ul className="watch">{look.watch.map(w => <li key={w}>{w}</li>)}</ul>}
          <p className="hint">
            A guess from the chemistry, so fire a test tile. Clay, thickness, kiln and cooling can all change it.
            {kiln.celsius === undefined && ' Fill in Firing below, such as Cone 6, to check that it melts.'}
          </p>
        </div>
        <div className="panel stack">
          <h3>Unity formula (UMF)</h3>
          <dl className="umf">
            {GROUPS.map(([title, oxides]) => {
              const present = oxides.filter(o => umf[o] !== undefined);
              return present.length > 0 && (
                <div key={title}>
                  <dt>{title}</dt>
                  {present.map(o => <dd key={o}><span>{o.split(/(\d+)/).map((part, i) => (i % 2 ? <sub key={i}>{part}</sub> : part))}</span> {amount(umf[o]!)}</dd>)}
                </div>
              );
            })}
          </dl>
          {Number.isFinite(silicaToAlumina) && <p>Silica to alumina: <strong>{silicaToAlumina.toFixed(1)}</strong></p>}
        </div>
      </div>
    </section>
  );
}
