import type { CeramicsData, SavedRecord } from './types.ts';

export function newId(): string {
  // randomUUID is missing when a phone opens the dev server over plain http, so build the id from random bytes.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

export function stamp<T extends object>(record: T, id: string = newId()): T & SavedRecord {
  return { ...record, id, modifiedAt: new Date().toISOString() };
}

/** Adds the record, or replaces the one with the same id. */
export function upsert<T extends SavedRecord>(list: T[], record: T): T[] {
  return list.some(r => r.id === record.id) ? list.map(r => (r.id === record.id ? record : r)) : [...list, record];
}

function mergeLists<T extends SavedRecord>(current: T[], incoming: T[]): T[] {
  return incoming.reduce((list, record) => {
    const existing = list.find(r => r.id === record.id);
    return existing && existing.modifiedAt >= record.modifiedAt ? list : upsert(list, record);
  }, current);
}

/** Combines two sets of data. Where both have a record, the most recently changed one wins. */
export function mergeData(current: CeramicsData, incoming: CeramicsData): CeramicsData {
  return {
    schemaVersion: 1,
    plasterMixes: mergeLists(current.plasterMixes, incoming.plasterMixes),
    moulds: mergeLists(current.moulds, incoming.moulds),
  };
}

type Unknown = Record<string, unknown>;
const isObject = (v: unknown): v is Unknown => typeof v === 'object' && v !== null;
const positive = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0;
const notNegative = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

function isRecord(v: unknown): v is Unknown {
  return isObject(v) && typeof v.id === 'string' && v.id !== '' && typeof v.name === 'string'
    && typeof v.modifiedAt === 'string' && !Number.isNaN(Date.parse(v.modifiedAt));
}

function isMix(v: unknown): boolean {
  return isRecord(v) && positive(v.plasterPerWater) && positive(v.yieldCm3PerLitre);
}

function isMould(v: unknown): boolean {
  if (!isRecord(v) || !isObject(v.shape)) return false;
  const s = v.shape;
  const shapeOk = positive(s.height)
    && (s.kind === 'box' ? positive(s.length) && positive(s.width) : s.kind === 'cylinder' && positive(s.diameter));
  return shapeOk && ['mm', 'cm', 'in'].includes(v.unit as string)
    && notNegative(v.modelCm3) && notNegative(v.wastePercent) && typeof v.mixId === 'string';
}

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
  if (!value.plasterMixes.every(isMix) || !value.moulds.every(isMould)) {
    throw new Error('Some records in that backup are damaged, so nothing was imported.');
  }
  return value as unknown as CeramicsData;
}
