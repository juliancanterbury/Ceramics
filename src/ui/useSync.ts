import { useEffect, useRef, useState } from 'react';
import type { CloudUser, OnlineState } from '../data/cloud.ts';
import { reconcile } from '../data/sync.ts';
import type { CeramicsData } from '../data/types.ts';
import type { UpdateData } from './useCeramicsData.ts';

const loadCloud = () => import('../data/cloud.ts');

export function useSync(data: CeramicsData, update: UpdateData) {
  /** undefined until Firebase has said whether someone is signed in. */
  const [user, setUser] = useState<CloudUser | null>();
  const [online, setOnline] = useState<OnlineState>();
  const [error, setError] = useState<string>();
  const [connected, setConnected] = useState(navigator.onLine);
  // Stops a refused upload being tried over and over. Retry or a new sign-in clears it.
  const [stopped, setStopped] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const updateRef = useRef(update);
  updateRef.current = update;

  useEffect(() => {
    const check = () => setConnected(navigator.onLine);
    window.addEventListener('online', check);
    window.addEventListener('offline', check);
    return () => {
      window.removeEventListener('online', check);
      window.removeEventListener('offline', check);
    };
  }, []);

  useEffect(() => {
    let ended = false;
    let stop: (() => void) | undefined;
    loadCloud().then(
      cloud => { if (!ended) stop = cloud.watchUser(setUser); },
      () => { if (!ended) setError('Syncing could not start. Reload the page when you\'re online.'); },
    );
    return () => { ended = true; stop?.(); };
  }, []);

  const uid = user?.uid;
  useEffect(() => {
    setOnline(undefined);
    setStopped(false);
    if (!uid) return;
    setError(undefined);
    let ended = false;
    let stop: (() => void) | undefined;
    void loadCloud().then(cloud => {
      if (ended) return;
      stop = cloud.watchRecords(uid, setOnline, e => {
        setStopped(true);
        setError(cloud.explainError(e));
      });
    });
    return () => { ended = true; stop?.(); };
  }, [uid, attempt]);

  // Runs after every change here or online. Once both sides match it finds nothing to do.
  useEffect(() => {
    if (!uid || !online || stopped) return;
    const { toUpload, changed } = reconcile(data, online.records);
    if (changed && !updateRef.current(current => reconcile(current, online.records).merged)) {
      setStopped(true);
      setError('Online changes could not be saved on this device.');
      return;
    }
    if (toUpload.length > 0) {
      void loadCloud().then(cloud => cloud.upload(uid, toUpload).catch(e => {
        setStopped(true);
        setError(cloud.explainError(e));
      }));
    }
  }, [uid, data, online, stopped]);

  const status = !connected || online?.live === false ? 'offline'
    : !online || online.uploading ? 'syncing'
      : 'synced';

  return { user, status, error, retry: () => setAttempt(n => n + 1) } as const;
}

export type Sync = ReturnType<typeof useSync>;
