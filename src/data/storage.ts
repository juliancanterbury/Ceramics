import { defaultData } from './defaults.ts';
import { parseData } from './records.ts';
import type { CeramicsData } from './types.ts';

export const STORAGE_KEY = 'ceramics-data';
const DAMAGED_KEY = 'ceramics-data-damaged';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** This is the only file that knows where data lives, so a sync service can replace it later. */
export function loadData(store: Store = localStorage): { data: CeramicsData; problem?: string } {
  let raw: string | null;
  try {
    raw = store.getItem(STORAGE_KEY);
  } catch {
    return { data: defaultData(), problem: 'This browser is blocking storage, so nothing you save will be kept.' };
  }
  if (raw === null) return { data: defaultData() };
  try {
    return { data: parseData(raw) };
  } catch {
    let kept = false;
    try {
      store.setItem(DAMAGED_KEY, raw);
      kept = true;
    } catch { /* storage is full: the message below says so */ }
    return {
      data: defaultData(),
      problem: kept
        ? `Your saved data could not be read, so the app has started fresh. The old data is kept in this browser's storage as "${DAMAGED_KEY}".`
        : 'Your saved data could not be read or copied aside. Saving anything now will replace it.',
    };
  }
}

export function saveData(data: CeramicsData, store: Store = localStorage): void {
  store.setItem(STORAGE_KEY, JSON.stringify(data));
}
