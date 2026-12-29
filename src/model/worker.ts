import occtWasm from 'occt-import-js/dist/occt-import-js.wasm?url';
import { analyse, guessUpright, MeshError, packMesh, parseStl, unpackMesh, type Mesh, type MeshAnalysis, type Rotation } from '../core/mesh.ts';

// Runs apart from the page, so it stays responsive while a big model is measured.

export interface Requests {
  read: { ask: { name: string; bytes: Uint8Array }; answer: { mesh: Mesh; packed: Uint8Array<ArrayBuffer>; upright: Rotation } };
  unpack: { ask: { packed: Uint8Array }; answer: Mesh };
  analyse: { ask: { mesh: Mesh; rotation: Rotation }; answer: MeshAnalysis };
}

async function squeeze(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream): Promise<Uint8Array<ArrayBuffer>> {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}

/** Big enough for a detailed piece, small enough to sync to a phone within the free limits. */
const MAX_PACKED_BYTES = 8_000_000;

const handlers: { [K in keyof Requests]: (ask: Requests[K]['ask']) => Promise<Requests[K]['answer']> } = {
  async read({ name, bytes }) {
    const mesh = /\.stl$/i.test(name)
      ? parseStl(bytes)
      : await (await import('./step.ts')).parseStep(bytes, () => new URL(occtWasm, self.location.href).href);
    const packed = await squeeze(packMesh(mesh), new CompressionStream('gzip'));
    if (packed.length > MAX_PACKED_BYTES) {
      throw new MeshError(`That model is too detailed to save (${(mesh.triangles.length / 3).toLocaleString('en-AU')} triangles). Export it with fewer triangles.`);
    }
    return { mesh, packed, upright: guessUpright(mesh) };
  },
  async unpack({ packed }) {
    return unpackMesh(await squeeze(new Uint8Array(packed), new DecompressionStream('gzip')).catch(() => new Uint8Array()));
  },
  async analyse({ mesh, rotation }) {
    return analyse(mesh, rotation);
  },
};

self.onmessage = async (e: MessageEvent<{ id: number; kind: keyof Requests; ask: never }>) => {
  const { id, kind, ask } = e.data;
  try {
    self.postMessage({ id, answer: await handlers[kind](ask) });
  } catch (error) {
    // Only our own messages are worth showing as they are.
    self.postMessage({ id, error: error instanceof MeshError ? error.message : 'That model could not be read.' });
  }
};
