import { useEffect, useState } from 'react';
import { loadData, saveData, STORAGE_KEY } from '../data/storage.ts';
import type { CeramicsData } from '../data/types.ts';

export type UpdateData = (change: (current: CeramicsData) => CeramicsData) => boolean;

export function useCeramicsData() {
  const [initial] = useState(() => loadData());
  const [data, setData] = useState(initial.data);
  const [problem, setProblem] = useState(initial.problem);

  // Pick up changes made in another tab, so this one doesn't save over them.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === STORAGE_KEY) setData(loadData().data); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  /** Returns false, leaving everything as it was, if the browser refuses to save. */
  const update: UpdateData = change => {
    const next = change(data);
    try {
      saveData(next);
    } catch {
      setProblem('That could not be saved: this browser\'s storage is full or blocked.');
      return false;
    }
    setData(next);
    setProblem(undefined);
    return true;
  };

  return { data, update, problem };
}
