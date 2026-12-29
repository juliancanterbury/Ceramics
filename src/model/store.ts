/** Keeps the 3D models on this device, packed, by id. They are too big for the storage the records use. */

const DB_NAME = 'ceramics-models';
const STORE = 'models';

let opening: Promise<IDBDatabase> | undefined;
function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch(e => { opening = undefined; throw e; });
  return opening;
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const request = action(transaction.objectStore(STORE));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = transaction.onerror = () => reject(transaction.error ?? request.error);
  });
}

const listeners = new Set<(id: string) => void>();
/** Tells you when a model arrives, for example from another device. */
export function onModelAdded(listener: (id: string) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const announceModel = (id: string) => listeners.forEach(l => l(id));

export const getModel = (id: string): Promise<Uint8Array<ArrayBuffer> | undefined> => run('readonly', s => s.get(id));

export async function putModel(id: string, packed: Uint8Array<ArrayBuffer>): Promise<void> {
  await run('readwrite', s => s.put(packed, id));
  announceModel(id);
}

export const modelIds = async (): Promise<string[]> => (await run('readonly', s => s.getAllKeys())).map(String);

export async function keepOnlyModels(ids: Set<string>): Promise<void> {
  for (const id of await modelIds()) if (!ids.has(id)) await run('readwrite', s => s.delete(id));
}
