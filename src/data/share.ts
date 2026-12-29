import type { CeramicsData, PlasterMix, SavedMould } from './types.ts';
import { isView, type SavedView } from './view.ts';
import { isMix, isMould, stamp } from './records.ts';

/** A copy of one mould that anyone with its link can see. It goes online under the mould's own id, which can't be guessed. */
export interface SharedMould {
  mould: SavedMould;
  mix: PlasterMix;
  /** How to open the 3D view. */
  view?: SavedView;
}

/** Returns undefined for anything damaged. A damaged view is only left out, as the usual one will do. */
export function readShared(value: unknown): SharedMould | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { mould, mix, view } = value as Record<string, unknown>;
  return isMould(mould) && isMix(mix) ? { mould, mix, ...(isView(view) && { view }) } : undefined;
}

export const isSameShare = (a: SharedMould, b: SharedMould) =>
  a.mould.modifiedAt === b.mould.modifiedAt && a.mix.id === b.mix.id && a.mix.modifiedAt === b.mix.modifiedAt;

// After the # so the id is not sent to the web host.
export const shareLink = (page: string, id: string) => `${page.split('#')[0]}#share=${id}`;
export const sharedIdIn = (hash: string): string | undefined => /^#share=([a-z0-9][a-z0-9.-]{0,99})$/i.exec(hash)?.[1];

/** Saves someone else's mould as a new one of your own, with its mix unless you already have one that is the same. */
export function addCopy(data: CeramicsData, { mould, mix }: SharedMould): { data: CeramicsData; copy: SavedMould } {
  const mine = data.plasterMixes.find(m => m.plasterPerWater === mix.plasterPerWater && m.yieldCm3PerLitre === mix.yieldCm3PerLitre);
  const used = mine ?? stamp(mix);
  const copy = stamp({ ...mould, mixId: used.id });
  return {
    copy,
    data: { ...data, plasterMixes: mine ? data.plasterMixes : [...data.plasterMixes, used], moulds: [...data.moulds, copy] },
  };
}
