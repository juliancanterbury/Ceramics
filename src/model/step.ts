import occtimportjs from 'occt-import-js';
import { meshFromTriangles, MeshError, type Mesh } from '../core/mesh.ts';

/** Reads a STEP file as a mesh in millimetres. `locateFile` says where the 7.6 MB reader is; Node finds it by itself. */
export async function parseStep(bytes: Uint8Array, locateFile?: () => string): Promise<Mesh> {
  const reader = await occtimportjs(locateFile && { locateFile });
  const result = reader.ReadStepFile(bytes, {
    linearUnit: 'millimeter',
    linearDeflectionType: 'bounding_box_ratio',
    linearDeflection: 0.0005,
    angularDeflection: 0.2,
  });
  if (!result.success) throw new MeshError('That STEP file could not be read.');
  const points: number[] = [];
  for (const { attributes, index } of result.meshes) {
    for (const corner of index.array) {
      points.push(attributes.position.array[corner * 3], attributes.position.array[corner * 3 + 1], attributes.position.array[corner * 3 + 2]);
    }
  }
  if (points.length === 0) throw new MeshError('There is no 3D shape in that file.');
  return meshFromTriangles(points);
}
