/** 3D model geometry. No interface, storage or file-format libraries in here. */

/** A triangle mesh with corners snapped to a fine grid (65,536 steps along its longest side), so touching triangles share corners. */
export interface Mesh {
  origin: [number, number, number];
  /** Size of one grid step, in the file's own unit. */
  step: number;
  /** x, y, z for each corner, in grid steps from the origin. */
  corners: Uint16Array;
  /** Three corner numbers for each triangle. */
  triangles: Uint32Array;
}

export class MeshError extends Error {}

/** Builds a mesh from loose triangles: nine numbers each. */
export function meshFromTriangles(points: ArrayLike<number>): Mesh {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < points.length; i++) {
    const v = points[i];
    if (!Number.isFinite(v)) throw new MeshError('That model contains damaged coordinates.');
    if (v < min[i % 3]) min[i % 3] = v;
    if (v > max[i % 3]) max[i % 3] = v;
  }
  const longest = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
  if (!(longest > 0)) throw new MeshError('There is no 3D shape in that file.');
  const step = longest / 65535;

  const numbers = new Map<number, number>();
  const corners: number[] = [];
  const triangles: number[] = [];
  const cornerAt = (i: number): number => {
    const x = Math.round((points[i] - min[0]) / step);
    const y = Math.round((points[i + 1] - min[1]) / step);
    const z = Math.round((points[i + 2] - min[2]) / step);
    const key = (x * 65536 + y) * 65536 + z;
    let n = numbers.get(key);
    if (n === undefined) {
      n = numbers.size;
      numbers.set(key, n);
      corners.push(x, y, z);
    }
    return n;
  };
  for (let i = 0; i + 8 < points.length; i += 9) {
    const a = cornerAt(i);
    const b = cornerAt(i + 3);
    const c = cornerAt(i + 6);
    if (a !== b && b !== c && c !== a) triangles.push(a, b, c);
  }
  return { origin: [min[0], min[1], min[2]], step, corners: Uint16Array.from(corners), triangles: Uint32Array.from(triangles) };
}

export function parseStl(bytes: Uint8Array): Mesh {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = bytes.length >= 84 ? view.getUint32(80, true) : 0;
  // Some binary files also start with the word "solid", so go by the exact length instead.
  if (count > 0 && bytes.length >= 84 + count * 50 && !(bytes.length > 84 + count * 50 + 1024)) {
    const points = new Float32Array(count * 9);
    for (let t = 0; t < count; t++) {
      for (let k = 0; k < 9; k++) points[t * 9 + k] = view.getFloat32(84 + t * 50 + 12 + k * 4, true);
    }
    return meshFromTriangles(points);
  }
  const text = new TextDecoder().decode(bytes);
  const points: number[] = [];
  for (const m of text.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/gi)) points.push(Number(m[1]), Number(m[2]), Number(m[3]));
  if (points.length < 9 || points.length % 9 !== 0) throw new MeshError('That STL file is empty or damaged.');
  return meshFromTriangles(points);
}

/** Row by row 3x3 rotation, made only of quarter turns, so every number is 0, 1 or -1. */
export type Rotation = readonly number[];
export const UPRIGHT: Rotation = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const TIP: Rotation = [1, 0, 0, 0, 0, -1, 0, 1, 0];
const TURN: Rotation = [0, -1, 0, 1, 0, 0, 0, 0, 1];

const combine = (a: Rotation, b: Rotation): number[] =>
  Array.from({ length: 9 }, (_, i) => {
    const row = i - (i % 3);
    const sum = a[row] * b[i % 3] + a[row + 1] * b[3 + (i % 3)] + a[row + 2] * b[6 + (i % 3)];
    return sum + 0; // turns -0 into 0
  });

/** A quarter turn towards the front. */
export const tip = (r: Rotation) => combine(TIP, r);
/** A quarter turn on the spot. */
export const turn = (r: Rotation) => combine(TURN, r);

export function isRotation(v: unknown): v is number[] {
  if (!Array.isArray(v) || v.length !== 9 || !v.every(n => n === 0 || n === 1 || n === -1)) return false;
  const r = v as number[];
  const determinant = r[0] * (r[4] * r[8] - r[5] * r[7]) - r[1] * (r[3] * r[8] - r[5] * r[6]) + r[2] * (r[3] * r[7] - r[4] * r[6]);
  return determinant === 1 && [0, 3, 6].every(i => Math.abs(r[i]) + Math.abs(r[i + 1]) + Math.abs(r[i + 2]) === 1);
}

export interface PlacedMesh { points: Float32Array; size: [number, number, number]; radius: number }

/** Corner positions after rotating, centred left to right and front to back, standing on zero. In the file's unit. */
export function place(mesh: Mesh, rotation: Rotation): PlacedMesh {
  const { corners, step } = mesh;
  const points = new Float32Array(corners.length);
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < corners.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      const v = (rotation[a * 3] * corners[i] + rotation[a * 3 + 1] * corners[i + 1] + rotation[a * 3 + 2] * corners[i + 2]) * step;
      points[i + a] = v;
      if (v < min[a]) min[a] = v;
      if (v > max[a]) max[a] = v;
    }
  }
  const shift = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, min[2]];
  let radius = 0;
  for (let i = 0; i < points.length; i += 3) {
    for (let a = 0; a < 3; a++) points[i + a] -= shift[a];
    radius = Math.max(radius, Math.hypot(points[i], points[i + 1]));
  }
  return { points, size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]], radius };
}

export interface MeshAnalysis {
  size: [number, number, number];
  /** Distance from the middle to the furthest point sideways. */
  radius: number;
  /** Volume of the piece itself. */
  solid: number;
  /** Volume the piece would hold if filled to the brim, plus any sealed hollows. */
  inside: number;
  /** The surface has gaps, so the volume can't be trusted. */
  hasGaps: boolean;
  /** What each small cell of the piece's bounding box holds, for drawing: OUTSIDE, HOLLOW or SOLID. Ordered x, then y, then z. */
  cells: { count: [number, number, number]; inside: Uint8Array };
}

export const OUTSIDE = 0;
/** In the space the piece would hold if filled. */
export const HOLLOW = 160;
export const SOLID = 255;

const BLOCKED = [1, 2, 4];
const DRY = 8;
const WET = 16;
const REACHED = DRY | WET;

/**
 * Measures the piece by pouring water over it. The space around it is divided into cells, and water rises from the bottom,
 * passing between cells unless the surface is in the way. Cells reached only by first rising higher and spilling over a rim
 * are the inside of the piece. The hole through a handle is reached from the side, so it counts as outside.
 */
export function analyse(mesh: Mesh, rotation: Rotation, resolution = 160): MeshAnalysis {
  const { points, size, radius } = place(mesh, rotation);
  const { triangles } = mesh;
  if (!(size[0] > 0 && size[1] > 0 && size[2] > 0)) throw new MeshError('That model is flat, so it has no volume.');

  // Whole cells fit the bounding box exactly, with one spare layer all round for the water to get past.
  const target = Math.max(...size) / resolution;
  const count = size.map(s => Math.max(8, Math.round(s / target))) as [number, number, number];
  const cell = size.map((s, a) => s / count[a]);
  const low = [-size[0] / 2, -size[1] / 2, 0];
  const dim = count.map(n => n + 2);
  const stride = [1, dim[0], dim[0] * dim[1]];
  const cells = new Uint8Array(dim[0] * dim[1] * dim[2]);

  // For each direction, find where the surface crosses the lines joining cell centres, and block the way there.
  let signed = 0;
  for (let t = 0; t < triangles.length; t += 3) {
    const p = triangles[t] * 3;
    const q = triangles[t + 1] * 3;
    const r = triangles[t + 2] * 3;
    signed += points[p] * (points[q + 1] * points[r + 2] - points[q + 2] * points[r + 1])
      + points[p + 1] * (points[q + 2] * points[r] - points[q] * points[r + 2])
      + points[p + 2] * (points[q] * points[r + 1] - points[q + 1] * points[r]);
    for (let a = 0; a < 3; a++) {
      const b = (a + 1) % 3;
      const c = (a + 2) % 3;
      // Positions in cells, where cell n of the padded grid has its centre at exactly n.
      const pb = (points[p + b] - low[b]) / cell[b] + 0.5;
      const pc = (points[p + c] - low[c]) / cell[c] + 0.5;
      const qb = (points[q + b] - low[b]) / cell[b] + 0.5;
      const qc = (points[q + c] - low[c]) / cell[c] + 0.5;
      const rb = (points[r + b] - low[b]) / cell[b] + 0.5;
      const rc = (points[r + c] - low[c]) / cell[c] + 0.5;
      const area = (qb - pb) * (rc - pc) - (qc - pc) * (rb - pb);
      if (Math.abs(area) < 1e-12) continue;
      const pa = (points[p + a] - low[a]) / cell[a] + 0.5;
      const qa = (points[q + a] - low[a]) / cell[a] + 0.5;
      const ra = (points[r + a] - low[a]) / cell[a] + 0.5;
      // Slightly generous at the edges, so no line can slip between two triangles.
      const slack = 1e-5;
      const b0 = Math.max(0, Math.ceil(Math.min(pb, qb, rb) - slack));
      const b1 = Math.min(dim[b] - 1, Math.floor(Math.max(pb, qb, rb) + slack));
      const c0 = Math.max(0, Math.ceil(Math.min(pc, qc, rc) - slack));
      const c1 = Math.min(dim[c] - 1, Math.floor(Math.max(pc, qc, rc) + slack));
      const tolerance = -slack * (1 + 1 / Math.abs(area));
      for (let j = c0; j <= c1; j++) {
        for (let i = b0; i <= b1; i++) {
          const wq = ((i - pb) * (rc - pc) - (j - pc) * (rb - pb)) / area;
          const wr = ((qb - pb) * (j - pc) - (qc - pc) * (i - pb)) / area;
          if (wq < tolerance || wr < tolerance || wq + wr > 1 - tolerance) continue;
          const at = Math.min(Math.max(pa + wq * (qa - pa) + wr * (ra - pa), Math.min(pa, qa, ra)), Math.max(pa, qa, ra));
          const line = i * stride[b] + j * stride[c];
          const k = Math.floor(at);
          if (k >= 0 && k < dim[a] - 1) cells[line + k * stride[a]] |= BLOCKED[a];
          // A surface exactly on a cell centre blocks both sides of it.
          if (at - k < 1e-6 && k >= 1) cells[line + (k - 1) * stride[a]] |= BLOCKED[a];
        }
      }
    }
  }

  // Raise the water one layer at a time. It fills everything it can reach at each level before rising.
  let current: number[] = [0];
  let next: number[] = [];
  let wet = 0;
  let dry = 0;
  const layer = stride[2];
  const interior = (n: number) => {
    const x = n % dim[0];
    const y = Math.floor(n / dim[0]) % dim[1];
    const z = Math.floor(n / layer);
    return x > 0 && y > 0 && z > 0 && x <= count[0] && y <= count[1] && z <= count[2];
  };
  for (let level = 0; level < dim[2]; level++) {
    const visit = (n: number) => {
      if (cells[n] & REACHED) return;
      if (n >= (level + 1) * layer) next.push(n);
      else current.push(n);
    };
    while (current.length > 0) {
      const n = current.pop()!;
      if (cells[n] & REACHED) continue;
      const z = Math.floor(n / layer);
      cells[n] |= z < level ? WET : DRY;
      if (interior(n)) {
        if (z < level) wet++;
        else dry++;
      }
      const x = n % dim[0];
      const y = Math.floor(n / dim[0]) % dim[1];
      if (x + 1 < dim[0] && !(cells[n] & 1)) visit(n + 1);
      if (y + 1 < dim[1] && !(cells[n] & 2)) visit(n + stride[1]);
      if (z + 1 < dim[2] && !(cells[n] & 4)) visit(n + layer);
      if (x > 0 && !(cells[n - 1] & 1)) visit(n - 1);
      if (y > 0 && !(cells[n - stride[1]] & 2)) visit(n - stride[1]);
      if (z > 0 && !(cells[n - layer] & 4)) visit(n - layer);
    }
    [current, next] = [next, current];
  }

  const cellVolume = cell[0] * cell[1] * cell[2];
  const total = (count[0] * count[1] * count[2] - dry) * cellVolume;
  const counted = total - wet * cellVolume;
  const exact = Math.abs(signed) / 6;
  // The exact figure is better, except when separate parts overlap (it counts the overlap twice) or the surface is incomplete.
  const solid = Math.min(total, Math.abs(exact - counted) <= counted * 0.1 ? exact : counted);

  const inside = new Uint8Array(count[0] * count[1] * count[2]);
  let out = 0;
  for (let z = 1; z <= count[2]; z++) {
    for (let y = 1; y <= count[1]; y++) {
      for (let x = 1; x <= count[0]; x++) {
        const c = cells[x + y * stride[1] + z * layer];
        inside[out++] = c & DRY ? OUTSIDE : c & WET ? HOLLOW : SOLID;
      }
    }
  }
  return { size, radius, solid, inside: total - solid, hasGaps: counted < exact * 0.8, cells: { count, inside } };
}

/**
 * The part of the surface that plaster touches, as corner numbers like `mesh.triangles`. It leaves out the inside of a hollow
 * piece, and the rim, which is level with the top of the mould. `points` is the piece as placed for this analysis.
 */
export function plasterSurface(mesh: Mesh, points: Float32Array, analysis: MeshAnalysis): Uint32Array {
  const { size, cells: { count, inside } } = analysis;
  const cell = size.map((s, a) => s / count[a]);
  /** Whether plaster fills the cell at a position, or undefined above the top. */
  const isPlaster = (x: number, y: number, z: number): boolean | undefined => {
    const i = Math.floor((x + size[0] / 2) / cell[0]);
    const j = Math.floor((y + size[1] / 2) / cell[1]);
    const k = Math.floor(z / cell[2]);
    if (k >= count[2]) return undefined;
    if (i < 0 || j < 0 || k < 0 || i >= count[0] || j >= count[1]) return true;
    return inside[i + count[0] * (j + count[1] * k)] === OUTSIDE;
  };
  const kept: number[] = [];
  const reach = Math.max(...cell);
  for (let t = 0; t < mesh.triangles.length; t += 3) {
    const [a, b, c] = [mesh.triangles[t] * 3, mesh.triangles[t + 1] * 3, mesh.triangles[t + 2] * 3];
    const u = [0, 1, 2].map(n => points[b + n] - points[a + n]);
    const v = [0, 1, 2].map(n => points[c + n] - points[a + n]);
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const length = Math.hypot(...normal) || 1;
    const middle = [0, 1, 2].map(n => (points[a + n] + points[b + n] + points[c + n]) / 3);
    // Look one cell to either side, so it doesn't matter which way round the file lists its corners.
    const [ox, oy, oz] = normal.map(n => (n / length) * reach);
    const front = isPlaster(middle[0] + ox, middle[1] + oy, middle[2] + oz);
    const back = isPlaster(middle[0] - ox, middle[1] - oy, middle[2] - oz);
    if (front || back) kept.push(mesh.triangles[t], mesh.triangles[t + 1], mesh.triangles[t + 2]);
  }
  return Uint32Array.from(kept);
}

/** The way up that holds the most water, so a cup stands on its foot. Leaves the model alone unless another way is clearly better. */
export function guessUpright(mesh: Mesh): Rotation {
  const t1 = tip(UPRIGHT);
  const side = tip(turn(UPRIGHT));
  const options: Rotation[] = [UPRIGHT, t1, tip(t1), tip(tip(t1)), side, tip(tip(side))];
  const volumes = options.map(r => {
    const a = analyse(mesh, r, 48);
    return a.solid + a.inside;
  });
  const best = volumes.indexOf(Math.max(...volumes));
  return volumes[best] > volumes[0] * 1.1 ? options[best] : UPRIGHT;
}

const MAGIC = 0x314d4d43; // "CMM1"
const HEADER = 44;

export function packMesh(mesh: Mesh): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(HEADER + mesh.triangles.length * 4 + mesh.corners.length * 2);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, mesh.corners.length / 3, true);
  view.setUint32(8, mesh.triangles.length / 3, true);
  view.setFloat64(12, mesh.step, true);
  mesh.origin.forEach((v, i) => view.setFloat64(20 + i * 8, v, true));
  let at = HEADER;
  for (const v of mesh.triangles) { view.setUint32(at, v, true); at += 4; }
  for (const v of mesh.corners) { view.setUint16(at, v, true); at += 2; }
  return bytes;
}

export function unpackMesh(bytes: Uint8Array): Mesh {
  const damaged = () => new MeshError('The saved 3D model is damaged.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < HEADER || view.getUint32(0, true) !== MAGIC) throw damaged();
  const cornerCount = view.getUint32(4, true);
  const triangleCount = view.getUint32(8, true);
  if (bytes.length !== HEADER + triangleCount * 12 + cornerCount * 6) throw damaged();
  const triangles = new Uint32Array(triangleCount * 3);
  const corners = new Uint16Array(cornerCount * 3);
  let at = HEADER;
  for (let i = 0; i < triangles.length; i++, at += 4) {
    triangles[i] = view.getUint32(at, true);
    if (triangles[i] >= cornerCount) throw damaged();
  }
  for (let i = 0; i < corners.length; i++, at += 2) corners[i] = view.getUint16(at, true);
  const step = view.getFloat64(12, true);
  if (!(step > 0)) throw damaged();
  return { origin: [view.getFloat64(20, true), view.getFloat64(28, true), view.getFloat64(36, true)], step, corners, triangles };
}
