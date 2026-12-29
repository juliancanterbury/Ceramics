import { isGlaze, isMaterial, isMix, isMould, isSavedRecord } from './records.ts';
import type { CeramicsData, PlasterMix, SavedGlaze, SavedMaterial, SavedMould, SavedRecord } from './types.ts';

/** One record as stored online. A new kind of record, such as a slip, needs a line in each function below. */
export type OnlineRecord =
  | { kind: 'plasterMix'; record: PlasterMix }
  | { kind: 'mould'; record: SavedMould }
  | { kind: 'glaze'; record: SavedGlaze }
  | { kind: 'material'; record: SavedMaterial }
  | { kind: 'deleted'; record: SavedRecord };

/** Returns undefined for anything damaged, or written by a newer version of the app. */
export function readOnlineRecord(value: unknown): OnlineRecord | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const { kind, record } = value as { kind?: unknown; record?: unknown };
  if (kind === 'plasterMix' && isMix(record)) return { kind, record };
  if (kind === 'mould' && isMould(record)) return { kind, record };
  if (kind === 'glaze' && isGlaze(record)) return { kind, record };
  if (kind === 'material' && isMaterial(record)) return { kind, record };
  if (kind === 'deleted' && isSavedRecord(record)) return { kind, record };
  return undefined;
}

function flatten(data: CeramicsData): OnlineRecord[] {
  return [
    ...data.plasterMixes.map(record => ({ kind: 'plasterMix' as const, record })),
    ...data.moulds.map(record => ({ kind: 'mould' as const, record })),
    ...data.glazes.map(record => ({ kind: 'glaze' as const, record })),
    ...data.materials.map(record => ({ kind: 'material' as const, record })),
    ...data.deleted.map(record => ({ kind: 'deleted' as const, record })),
  ];
}

/**
 * Compares this device with what is online. For each record the most recent change wins, including a deletion.
 * `merged` is what this device should hold, and `toUpload` is what it has that is newer than online.
 */
export function reconcile(local: CeramicsData, online: OnlineRecord[]): { merged: CeramicsData; toUpload: OnlineRecord[]; changed: boolean } {
  const newest = new Map(flatten(local).map(r => [r.record.id, r]));
  const onlineDates = new Map(online.map(r => [r.record.id, r.record.modifiedAt]));
  const toUpload = [...newest.values()].filter(r => r.record.modifiedAt > (onlineDates.get(r.record.id) ?? ''));

  let changed = false;
  for (const r of online) {
    const mine = newest.get(r.record.id);
    if (mine && mine.record.modifiedAt >= r.record.modifiedAt) continue;
    newest.set(r.record.id, r);
    changed = true;
  }
  if (!changed) return { merged: local, toUpload, changed };

  const merged: CeramicsData = { schemaVersion: 1, plasterMixes: [], moulds: [], glazes: [], materials: [], deleted: [] };
  for (const r of newest.values()) {
    if (r.kind === 'plasterMix') merged.plasterMixes.push(r.record);
    else if (r.kind === 'mould') merged.moulds.push(r.record);
    else if (r.kind === 'glaze') merged.glazes.push(r.record);
    else if (r.kind === 'material') merged.materials.push(r.record);
    else merged.deleted.push(r.record);
  }
  return { merged, toUpload, changed };
}
