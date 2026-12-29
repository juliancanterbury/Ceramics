import { useEffect, useRef, useState } from 'react';
import type { CloudUser, OnlineState } from '../data/cloud.ts';
import { modelIdsIn } from '../data/records.ts';
import { reconcile, type OnlineRecord } from '../data/sync.ts';
import type { CeramicsData } from '../data/types.ts';
import { getModel, modelIds, putModel } from '../model/store.ts';
import type { UpdateData } from './useCeramicsData.ts';

const loadCloud = () => import('../data/cloud.ts');

/** Sends each 3D model before the mould that uses it, so other devices never see a mould whose model isn't online. */
async function uploadAll(uid: string, records: OnlineRecord[], modelsInUse: Set<string>) {
  const cloud = await loadCloud();
  const modelOf = (r: OnlineRecord) => (r.kind === 'mould' ? r.record.model : undefined);
  for (const r of records) {
    // A deleted mould takes its link with it. This comes first, so if it is interrupted it is tried again.
    // Until the rules for sharing are published this is refused, and then there are no links.
    if (r.kind === 'deleted') await cloud.stopSharing(uid, r.record.id).catch(e => { if (!cloud.isRefused(e)) throw e; });
  }
  const plain = records.filter(r => !modelOf(r));
  if (plain.length > 0) await cloud.upload(uid, plain);
  for (const r of records) {
    const model = modelOf(r);
    if (!model) continue;
    const packed = await getModel(model.id);
    if (packed) await cloud.uploadModel(uid, model.id, packed);
    await cloud.upload(uid, [r]);
  }
  if (records.some(r => r.kind === 'mould' || r.kind === 'deleted')) await cloud.cleanUpModels(uid, modelsInUse);
}

export function useSync(data: CeramicsData, update: UpdateData) {
  /** undefined until Firebase has said whether someone is signed in. */
  const [user, setUser] = useState<CloudUser | null>();
  const [online, setOnline] = useState<OnlineState>();
  const [error, setError] = useState<string>();
  const [connected, setConnected] = useState(navigator.onLine);
  // Stops a refused upload being tried over and over. Retry or a new sign-in clears it.
  const [stopped, setStopped] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const sending = useRef(false);
  const [sendingNow, setSendingNow] = useState(false);
  const [round, setRound] = useState(0);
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
    // One upload at a time, and only with a connection. Anything that changes meanwhile goes in the next round.
    if (toUpload.length === 0 || changed || sending.current || !online.live) return;
    sending.current = true;
    setSendingNow(true);
    void uploadAll(uid, toUpload, modelIdsIn(data)).catch(async e => {
      const cloud = await loadCloud();
      if (cloud.isConnectionError(e)) {
        await new Promise(resolve => setTimeout(resolve, 10_000));
        return;
      }
      setStopped(true);
      setError(cloud.explainError(e));
    }).finally(() => {
      sending.current = false;
      setSendingNow(false);
      setRound(n => n + 1);
    });
  }, [uid, data, online, stopped, round]);

  // Fetch other devices' 3D models ahead of time, so they are here when there is no connection.
  const live = online?.live ?? false;
  useEffect(() => {
    if (!uid || !live) return;
    let ended = false;
    void (async () => {
      const cloud = await loadCloud();
      const here = new Set(await modelIds());
      for (const id of modelIdsIn(data)) {
        if (ended) return;
        if (here.has(id)) continue;
        const packed = await cloud.downloadModel(uid, id);
        if (packed) await putModel(id, packed);
      }
    })().catch(() => { /* tried again after the next change or reconnection */ });
    return () => { ended = true; };
  }, [uid, live, data]);

  const status = !connected || online?.live === false ? 'offline'
    : !online || online.uploading || sendingNow ? 'syncing'
      : 'synced';

  return { user, status, error, retry: () => setAttempt(n => n + 1) } as const;
}

export type Sync = ReturnType<typeof useSync>;
