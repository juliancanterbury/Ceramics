import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { modelIdsIn, sorted } from '../data/records.ts';
import { loadData, saveData, STORAGE_KEY } from '../data/storage.ts';
import { keepOnlyModels } from '../model/store.ts';
import type { CeramicsData } from '../data/types.ts';

export type UpdateData = (change: (current: CeramicsData) => CeramicsData) => boolean;

export function useCeramicsData() {
  const [initial] = useState(() => loadData());
  const [data, setData] = useState(initial.data);
  const [problem, setProblem] = useState(initial.problem);
  // Always the latest data, so a change that arrives mid-way through another one builds on it.
  const latest = useRef(initial.data);

  const show = useCallback((next: CeramicsData) => {
    latest.current = next;
    setData(next);
  }, []);

  // Clear out 3D models that belonged to deleted moulds. Not if the data couldn't be read, as the models may still be wanted.
  useEffect(() => {
    if (!initial.problem) keepOnlyModels(modelIdsIn(initial.data)).catch(() => {});
  }, [initial]);

  // Pick up changes made in another tab, so this one doesn't save over them.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === STORAGE_KEY) show(loadData().data); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [show]);

  /** Returns false, leaving everything as it was, if the browser refuses to save. */
  const update: UpdateData = useCallback(change => {
    const next = change(latest.current);
    try {
      saveData(next);
    } catch {
      setProblem('That could not be saved: this browser\'s storage is full or blocked.');
      return false;
    }
    show(next);
    setProblem(undefined);
    return true;
  }, [show]);

  return { data: useMemo(() => sorted(data), [data]), update, problem };
}
