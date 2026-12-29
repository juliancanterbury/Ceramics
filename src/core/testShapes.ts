/** Simple closed shapes for tests, as loose triangles. */
type Point = [number, number, number];

export function boxTriangles([x0, y0, z0]: Point, [x1, y1, z1]: Point): number[] {
  const c: Point[] = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  return [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]]
    .flatMap(t => t.flatMap(i => c[i]));
}

/** Spins a profile of [radius, height] points around the upright axis. */
export function spunTriangles(profile: [number, number][], sides = 96): number[] {
  const out: number[] = [];
  const at = ([r, z]: [number, number], s: number): Point => [r * Math.cos((2 * Math.PI * s) / sides), r * Math.sin((2 * Math.PI * s) / sides), z];
  for (let i = 0; i + 1 < profile.length; i++) {
    for (let s = 0; s < sides; s++) {
      const [a, b, c, d] = [at(profile[i], s), at(profile[i], s + 1), at(profile[i + 1], s + 1), at(profile[i + 1], s)];
      out.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  return out;
}

/** 80 mm wide, 90 mm tall, 3 mm walls, 4 mm floor, and a 3 mm hollow under the foot. */
export const CUP: [number, number][] = [[0, 3], [25, 3], [25, 0], [40, 0], [40, 90], [37, 90], [37, 7], [0, 7]];

export function stlBytes(points: number[]): Uint8Array {
  const count = points.length / 9;
  const bytes = new Uint8Array(84 + count * 50);
  const view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode('solid misleading header'));
  view.setUint32(80, count, true);
  for (let t = 0; t < count; t++) {
    for (let k = 0; k < 9; k++) view.setFloat32(84 + t * 50 + 12 + k * 4, points[t * 9 + k], true);
  }
  return bytes;
}
