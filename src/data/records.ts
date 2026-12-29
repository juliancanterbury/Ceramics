import { isRotation } from '../core/mesh.ts';
import { analysisTotal, isOxide } from '../core/umf.ts';
import type { CeramicsData, PieceModel, PlasterMix, SavedGlaze, SavedMaterial, SavedMould, SavedRecord } from './types.ts';

export function newId(): string {
  // randomUUID is missing when a phone opens the dev server over plain http, so build the id from random bytes.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

/** Now, or just after `previous`, so an edit still counts as newer if another device's clock runs fast. */
function changedAt(previous?: SavedRecord): string {
  const after = previous ? Date.parse(previous.modifiedAt) + 1 : 0;
  return new Date(Math.max(Date.now(), after)).toISOString();
}

/** Marks a record as changed now. Pass the copy it replaces, if there is one, to keep its id. */
export function stamp<T extends object>(record: T, previous?: SavedRecord): T & SavedRecord {
  return { ...record, id: previous?.id ?? newId(), modifiedAt: changedAt(previous) };
}

/** Adds the record, or replaces the one with the same id. */
export function upsert<T extends SavedRecord>(list: T[], record: T): T[] {
  return list.some(r => r.id === record.id) ? list.map(r => (r.id === record.id ? record : r)) : [...list, record];
}

export function deleteRecord(data: CeramicsData, record: SavedRecord): CeramicsData {
  return {
    ...data,
    plasterMixes: data.plasterMixes.filter(r => r.id !== record.id),
    moulds: data.moulds.filter(r => r.id !== record.id),
    glazes: data.glazes.filter(r => r.id !== record.id),
    materials: data.materials.filter(r => r.id !== record.id),
    deleted: upsert(data.deleted, { id: record.id, modifiedAt: changedAt(record) }),
  };
}

/** Same order on every device, whatever order the records arrived in. */
export function sorted(data: CeramicsData): CeramicsData {
  const byName = (a: { name: string; id: string }, b: { name: string; id: string }) =>
    a.name.localeCompare(b.name, 'en-AU', { numeric: true }) || (a.id < b.id ? -1 : 1);
  return {
    ...data,
    plasterMixes: [...data.plasterMixes].sort((a, b) => a.plasterPerWater - b.plasterPerWater || byName(a, b)),
    moulds: [...data.moulds].sort(byName),
    glazes: [...data.glazes].sort(byName),
    materials: [...data.materials].sort(byName),
  };
}

/**
 * Adds a backup file to the current data, keeping the newer copy of each record. A backup never deletes anything,
 * and it brings back records deleted since it was made.
 */
export function importData(current: CeramicsData, backup: CeramicsData): CeramicsData {
  const deleted = new Map(current.deleted.map(r => [r.id, r]));
  const bringIn = <T extends SavedRecord>(list: T[], incoming: T[]): T[] => incoming.reduce((result, record) => {
    const tombstone = deleted.get(record.id);
    if (tombstone) {
      deleted.delete(record.id);
      return upsert(result, stamp(record, tombstone));
    }
    const existing = result.find(r => r.id === record.id);
    return existing && existing.modifiedAt >= record.modifiedAt ? result : upsert(result, record);
  }, list);
  return {
    schemaVersion: 1,
    plasterMixes: bringIn(current.plasterMixes, backup.plasterMixes),
    moulds: bringIn(current.moulds, backup.moulds),
    glazes: bringIn(current.glazes, backup.glazes),
    materials: bringIn(current.materials, backup.materials),
    deleted: [...deleted.values()],
  };
}

type Unknown = Record<string, unknown>;
const isObject = (v: unknown): v is Unknown => typeof v === 'object' && v !== null;
const positive = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0;
const notNegative = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

// Ids are also used as database document names, which can't contain slashes.
const isId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9][a-z0-9.-]{0,99}$/i.test(v);

// Dates must be in the one format that sorts as text.
export function isSavedRecord(v: unknown): v is SavedRecord {
  return isObject(v) && isId(v.id)
    && typeof v.modifiedAt === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v.modifiedAt)
    && !Number.isNaN(Date.parse(v.modifiedAt));
}

const isNamed = (v: unknown): v is Unknown => isObject(v) && isSavedRecord(v) && 'name' in v && typeof v.name === 'string';

export function isMix(v: unknown): v is PlasterMix {
  return isNamed(v) && positive(v.plasterPerWater) && positive(v.yieldCm3PerLitre);
}

function isPieceModel(v: unknown): v is PieceModel {
  return isObject(v) && isId(v.id) && typeof v.fileName === 'string' && positive(v.mmPerUnit) && isRotation(v.rotation)
    && typeof v.fillInside === 'boolean' && Array.isArray(v.sizeMm) && v.sizeMm.length === 3 && v.sizeMm.every(positive)
    && positive(v.radiusMm) && notNegative(v.solidCm3) && notNegative(v.insideCm3);
}

export function isMould(v: unknown): v is SavedMould {
  if (!isNamed(v) || !isObject(v.shape)) return false;
  const s = v.shape;
  const shapeOk = positive(s.height)
    && (s.kind === 'box' ? positive(s.length) && positive(s.width) : s.kind === 'cylinder' && positive(s.diameter));
  return shapeOk && ['mm', 'cm', 'in'].includes(v.unit as string)
    && notNegative(v.modelCm3) && notNegative(v.wastePercent) && typeof v.mixId === 'string'
    && (v.model === undefined || isPieceModel(v.model));
}

const isIngredient = (v: unknown) => isObject(v) && typeof v.name === 'string' && positive(v.amount);

export function isGlaze(v: unknown): v is SavedGlaze {
  return isNamed(v) && typeof v.firing === 'string' && typeof v.notes === 'string'
    && Array.isArray(v.base) && v.base.length > 0 && v.base.every(isIngredient)
    && Array.isArray(v.extras) && v.extras.every(isIngredient);
}

export function isMaterial(v: unknown): v is SavedMaterial {
  return isNamed(v) && isObject(v.analysis) && Object.entries(v.analysis).every(([oxide, percent]) => isOxide(oxide) && positive(percent))
    && analysisTotal(v.analysis) > 0 && analysisTotal(v.analysis) < 101;
}

/** Ids of every 3D model the saved moulds use. */
export const modelIdsIn = (data: CeramicsData) => new Set(data.moulds.flatMap(m => (m.model ? [m.model.id] : [])));

/** Reads exported or stored JSON, throwing if any of it is not valid Ceramics data. */
export function parseData(json: string): CeramicsData {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  if (!isObject(value) || !Array.isArray(value.plasterMixes) || !Array.isArray(value.moulds)) {
    throw new Error('That file is not a Ceramics backup.');
  }
  if (value.schemaVersion !== 1) throw new Error('That backup was made by a different version of the app.');
  // Data saved before syncing was added has no list of deletions, and data saved before glazes were added has none of those or their materials.
  const deleted: unknown = value.deleted ?? [];
  const glazes: unknown = value.glazes ?? [];
  const materials: unknown = value.materials ?? [];
  if (!value.plasterMixes.every(isMix) || !value.moulds.every(isMould) || !Array.isArray(glazes) || !glazes.every(isGlaze)
    || !Array.isArray(materials) || !materials.every(isMaterial)
    || !Array.isArray(deleted) || !deleted.every(isSavedRecord)) {
    throw new Error('Some records in that backup are damaged, so nothing was imported.');
  }
  return { schemaVersion: 1, plasterMixes: value.plasterMixes, moulds: value.moulds, glazes, materials, deleted };
}
