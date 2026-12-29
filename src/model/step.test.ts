import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { analyse, UPRIGHT } from '../core/mesh.ts';
import { parseStep } from './step.ts';

const sample = (name: string) => readFileSync(new URL(`../../node_modules/occt-import-js/test/testfiles/${name}`, import.meta.url));

it('reads a STEP cube at the right size', async () => {
  const cube = analyse(await parseStep(sample('simple-basic-cube/cube.stp')), UPRIGHT);
  const [x, y, z] = cube.size;
  expect(x).toBeCloseTo(y, 2);
  expect(y).toBeCloseTo(z, 2);
  expect(Math.abs(cube.solid / (x * y * z) - 1)).toBeLessThan(0.001);
});

it('says so when a file is not STEP', async () => {
  await expect(parseStep(new TextEncoder().encode('not a step file'))).rejects.toThrow(/STEP/);
});
