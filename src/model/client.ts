import type { Mesh, MeshAnalysis, Rotation } from '../core/mesh.ts';
import type { Requests } from './worker.ts';

let worker: Worker | undefined;
let lastId = 0;
const waiting = new Map<number, { resolve: (answer: never) => void; reject: (error: Error) => void }>();

function start(): Worker {
  const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  w.onmessage = (e: MessageEvent<{ id: number; answer: never; error?: string }>) => {
    const request = waiting.get(e.data.id);
    waiting.delete(e.data.id);
    if (e.data.error !== undefined) request?.reject(new Error(e.data.error));
    else request?.resolve(e.data.answer);
  };
  // It could not load, or ran out of memory. Fail what was asked, and start afresh next time.
  w.onerror = () => {
    for (const request of waiting.values()) request.reject(new Error('The model reader stopped. If you\'re offline, connect and try again.'));
    waiting.clear();
    w.terminate();
    worker = undefined;
  };
  return w;
}

function ask<K extends keyof Requests>(kind: K, question: Requests[K]['ask']): Promise<Requests[K]['answer']> {
  worker ??= start();
  const id = ++lastId;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    worker!.postMessage({ id, kind, ask: question });
  });
}

export const readModelFile = async (file: File) => ask('read', { name: file.name, bytes: new Uint8Array(await file.arrayBuffer()) });
export const unpackModel = (packed: Uint8Array): Promise<Mesh> => ask('unpack', { packed });
export const analyseModel = (mesh: Mesh, rotation: Rotation): Promise<MeshAnalysis> => ask('analyse', { mesh, rotation });
