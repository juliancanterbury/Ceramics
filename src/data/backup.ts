import { getModel, putModel } from '../model/store.ts';
import { modelIdsIn, parseData } from './records.ts';
import type { CeramicsData } from './types.ts';

/** A backup is the saved data plus the 3D models it uses, as text. */
export async function makeBackup(data: CeramicsData): Promise<{ json: string; missing: number }> {
  const models: Record<string, string> = {};
  let missing = 0;
  for (const id of modelIdsIn(data)) {
    const packed = await getModel(id);
    if (packed) models[id] = toBase64(packed);
    else missing++;
  }
  return { json: JSON.stringify({ ...data, models }, null, 2), missing };
}

/** Checks the file, stores its 3D models, and returns its records. */
export async function readBackup(json: string): Promise<CeramicsData> {
  const data = parseData(json);
  const models: unknown = (JSON.parse(json) as { models?: unknown }).models ?? {};
  for (const id of modelIdsIn(data)) {
    const text: unknown = (models as Record<string, unknown>)[id];
    if (typeof text === 'string' && !(await getModel(id))) await putModel(id, fromBase64(text));
  }
  return data;
}

export function toBase64(bytes: Uint8Array): string {
  let text = '';
  // In pieces, because a function can't take millions of arguments.
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

export function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  let decoded: string;
  try {
    decoded = atob(text);
  } catch {
    throw new Error('A 3D model in that backup is damaged, so nothing was imported.');
  }
  return Uint8Array.from(decoded, c => c.charCodeAt(0));
}
