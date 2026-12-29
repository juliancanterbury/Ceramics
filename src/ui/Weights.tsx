import type { PlasterMixResult } from '../core/plaster.ts';
import { cm3, kilos } from './format.ts';

export function Weights({ result }: { result: PlasterMixResult }) {
  return (
    <>
      <dl className="weights">
        <div><dt>Water</dt><dd>{kilos(result.waterG)} <small>L</small></dd></div>
        <div><dt>Dry plaster</dt><dd>{kilos(result.plasterG)} <small>kg</small></dd></div>
      </dl>
      <dl className="breakdown">
        <div><dt>Total weight</dt><dd>{kilos(result.totalG)} kg</dd></div>
        <div><dt>Mould once dried out</dt><dd>about {kilos(result.driedMouldG)} kg</dd></div>
        <div><dt>Mould box</dt><dd>{cm3(result.mouldCm3)}</dd></div>
        <div><dt>Plaster to fill it</dt><dd>{cm3(result.plasterCm3)}</dd></div>
        <div><dt>With waste</dt><dd>{cm3(result.plasterWithWasteCm3)}</dd></div>
      </dl>
    </>
  );
}
