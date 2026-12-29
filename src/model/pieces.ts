import type { Mesh, MeshAnalysis, Rotation } from '../core/mesh.ts';
import { newId } from '../data/records.ts';
import type { PieceModel } from '../data/types.ts';
import { analyseModel, readModelFile, unpackModel } from './client.ts';
import { announceModel, getModel, putModel } from './store.ts';

/** The last few models used, so turning or reopening one is quick. */
const meshes = new Map<string, Promise<Mesh>>();
const analyses = new Map<string, Promise<MeshAnalysis>>();
const REMEMBERED = 6;

function remember<T>(cache: Map<string, Promise<T>>, key: string, make: () => Promise<T>): Promise<T> {
  let value = cache.get(key);
  if (!value) {
    value = make();
    // A failure is forgotten, so it can be tried again.
    value.catch(() => cache.delete(key));
    cache.set(key, value);
    if (cache.size > REMEMBERED) cache.delete(cache.keys().next().value!);
  }
  return value;
}

/** Read from a file but not saved with a mould yet. */
const unsaved = new Map<string, Uint8Array<ArrayBuffer>>();

/** Makes a model from someone else's link usable without storing it. */
export function holdPiece(id: string, packed: Uint8Array<ArrayBuffer>) {
  unsaved.set(id, packed);
  announceModel(id);
}

export const isStl = (fileName: string) => /\.stl$/i.test(fileName);

export async function openModelFile(file: File): Promise<PieceModel> {
  const { mesh, packed, upright } = await readModelFile(file);
  const id = newId();
  unsaved.set(id, packed);
  void remember(meshes, id, () => Promise.resolve(mesh));
  return measured({ id, fileName: file.name, mmPerUnit: 1, rotation: [...upright], fillInside: true });
}

/** Returns undefined if the model isn't on this device. */
export async function loadPiece(id: string, rotation: Rotation): Promise<{ mesh: Mesh; analysis: MeshAnalysis } | undefined> {
  if (!meshes.has(id)) {
    const packed = unsaved.get(id) ?? await getModel(id);
    if (!packed) return undefined;
    void remember(meshes, id, () => unpackModel(packed)).catch(() => {});
  }
  const mesh = await meshes.get(id)!;
  return { mesh, analysis: await remember(analyses, `${id} ${rotation.join()}`, () => analyseModel(mesh, rotation)) };
}

/** Works out the sizes and volumes for a model as it is now turned and scaled. */
export async function measured(piece: Pick<PieceModel, 'id' | 'fileName' | 'mmPerUnit' | 'rotation' | 'fillInside'>): Promise<PieceModel> {
  const loaded = await loadPiece(piece.id, piece.rotation);
  if (!loaded) throw new Error('The 3D model isn\'t on this device yet.');
  const { size, radius, solid, inside } = loaded.analysis;
  const round = (v: number) => Number(v.toPrecision(7));
  const cm3PerUnit3 = piece.mmPerUnit ** 3 / 1000;
  return {
    id: piece.id,
    fileName: piece.fileName,
    mmPerUnit: piece.mmPerUnit,
    rotation: piece.rotation,
    fillInside: piece.fillInside,
    sizeMm: size.map(s => round(s * piece.mmPerUnit)),
    radiusMm: round(radius * piece.mmPerUnit),
    solidCm3: round(solid * cm3PerUnit3),
    insideCm3: round(inside * cm3PerUnit3),
  };
}

/** What the plaster has to leave room for. */
export const pieceVolumeCm3 = (p: PieceModel) => p.solidCm3 + (p.fillInside ? p.insideCm3 : 0);

/** Stores a newly opened model on this device for good. Call before saving the mould that uses it. */
export async function keepPiece(id: string): Promise<void> {
  const packed = unsaved.get(id);
  if (!packed) return;
  await putModel(id, packed);
  unsaved.delete(id);
}
