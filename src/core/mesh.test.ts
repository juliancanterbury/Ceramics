import { describe, expect, it } from 'vitest';
import { analyse, guessUpright, isRotation, meshFromTriangles, packMesh, parseStl, place, plasterSurface, tip, turn, unpackMesh, UPRIGHT } from './mesh.ts';
import { boxTriangles, CUP, spunTriangles, stlBytes } from './testShapes.ts';

const facets = (96 / 2) * Math.sin((2 * Math.PI) / 96); // area of the 96-sided "circle" of radius 1
const disc = (r: number) => facets * r * r;
const within = (value: number, wanted: number, percent: number) => expect(Math.abs(value / wanted - 1) * 100).toBeLessThan(percent);

const cup = meshFromTriangles(spunTriangles(CUP));
const cupSolid = disc(40) * 90 - disc(37) * 83 - disc(25) * 3;
const cupInside = disc(37) * 83;

// A handle that meets the wall, sticks out 25 mm, and has a hole you can put a finger through.
const handle = [
  ...boxTriangles([38, -5, 65], [65, 5, 73]),
  ...boxTriangles([38, -5, 20], [65, 5, 28]),
  ...boxTriangles([57, -5, 20], [65, 5, 73]),
];

describe('measuring a piece', () => {
  it('gets a solid block exactly right', () => {
    const a = analyse(meshFromTriangles(boxTriangles([5, 5, 5], [25, 35, 45])), UPRIGHT);
    expect(a.size.map(Math.round)).toEqual([20, 30, 40]);
    within(a.solid, 24000, 0.1);
    expect(a.inside / a.solid).toBeLessThan(0.001);
    expect(a.hasGaps).toBe(false);
  });

  it('adds the inside of a cup, but not the hollow under its foot', () => {
    const a = analyse(cup, UPRIGHT);
    within(a.solid, cupSolid, 0.1);
    within(a.inside, cupInside, 1);
    within(a.solid + a.inside, cupSolid + cupInside, 0.7);
  });

  it('does not fill the hole in a handle', () => {
    const a = analyse(meshFromTriangles([...spunTriangles(CUP), ...handle]), UPRIGHT);
    // Outside the cup wall the handle is two 25 x 8 mm arms and a 37 x 8 mm bar, all 10 mm thick.
    const outside = (2 * 25 * 8 + 37 * 8) * 10;
    within(a.solid + a.inside, cupSolid + cupInside + outside, 1);
  });

  it('holds nothing upside down, apart from the foot', () => {
    const a = analyse(cup, tip(tip(UPRIGHT)));
    within(a.solid + a.inside, cupSolid + disc(25) * 3, 3);
  });

  it('copes with walls thinner than a cell', () => {
    const thin = meshFromTriangles(spunTriangles([[0, 0], [100, 0], [100, 200], [99.7, 200], [99.7, 0.3], [0, 0.3]]));
    const a = analyse(thin, UPRIGHT, 80);
    within(a.solid + a.inside, disc(100) * 200, 1.5);
  });

  it('notices a missing side', () => {
    const open = boxTriangles([0, 0, 0], [20, 20, 20]).slice(18 * 2);
    expect(analyse(meshFromTriangles(open), UPRIGHT).hasGaps).toBe(true);
  });
});

describe('the surface plaster touches', () => {
  const area = (points: Float32Array, triangles: Uint32Array) => {
    let sum = 0;
    for (let t = 0; t < triangles.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map(k => [0, 1, 2].map(n => points[triangles[t + k] * 3 + n]));
      const u = b.map((v, n) => v - a[n]);
      const v = c.map((w, n) => w - a[n]);
      sum += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
    }
    return sum;
  };

  it('is the outside and foot of a cup, without its inside or rim', () => {
    const { points } = place(cup, UPRIGHT);
    const round = (r: number) => 2 * Math.PI * r;
    const wanted = round(40) * 90 + Math.PI * 40 ** 2 + round(25) * 3;
    within(area(points, plasterSurface(cup, points, analyse(cup, UPRIGHT))), wanted, 1);
  });

  it('does not depend on which way round the triangles are listed', () => {
    const flipped = { ...cup, triangles: cup.triangles.slice().reverse() };
    const { points } = place(cup, UPRIGHT);
    expect(plasterSurface(flipped, points, analyse(flipped, UPRIGHT)).length)
      .toBe(plasterSurface(cup, points, analyse(cup, UPRIGHT)).length);
  });
});

describe('which way is up', () => {
  it('stands a cup up, however it was drawn', () => {
    let r = UPRIGHT;
    for (const move of [tip, tip, tip, turn, tip]) {
      r = move(r);
      expect(isRotation(r)).toBe(true);
      const m = analyse(cup, r, 48); // shape check only
      expect(m.size.some(s => Math.round(s) === 90)).toBe(true);
      const lying = spunTriangles(CUP).map((_, i, p) => {
        const b = i - (i % 3);
        const row = (i % 3) * 3;
        return r[row] * p[b] + r[row + 1] * p[b + 1] + r[row + 2] * p[b + 2];
      });
      const mesh = meshFromTriangles(lying);
      const a = analyse(mesh, guessUpright(mesh));
      within(a.solid + a.inside, cupSolid + cupInside, 1);
    }
  });

  it('rejects anything but quarter turns', () => {
    expect(isRotation([1, 0, 0, 0, 1, 0, 0, 0, -1])).toBe(false);
    expect(isRotation([1, 1, 0, 0, 1, 0, 0, 0, 1])).toBe(false);
    expect(isRotation('x')).toBe(false);
  });
});

describe('files', () => {
  const block = boxTriangles([0, 0, 0], [10, 20, 30]);

  it('reads binary and text STL the same', () => {
    let text = 'solid x\n';
    for (let i = 0; i < block.length; i += 9) {
      text += 'facet normal 0 0 0\nouter loop\n';
      for (let k = 0; k < 9; k += 3) text += `vertex ${block[i + k]}.0 ${block[i + k + 1]}e0 ${block[i + k + 2]}\n`;
      text += 'endloop\nendfacet\n';
    }
    const binary = parseStl(stlBytes(block));
    expect(binary.corners.length / 3).toBe(8);
    expect(parseStl(new TextEncoder().encode(`${text}endsolid x`))).toEqual(binary);
  });

  it('rejects other files', () => {
    expect(() => parseStl(new TextEncoder().encode('hello'))).toThrow(/STL/);
    expect(() => parseStl(new Uint8Array(200))).toThrow();
  });

  it('packs and unpacks', () => {
    expect(unpackMesh(packMesh(cup))).toEqual(cup);
    expect(() => unpackMesh(packMesh(cup).slice(0, -1))).toThrow(/damaged/);
  });
});
