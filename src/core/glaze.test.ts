import { describe, expect, it } from 'vitest';
import { calculateGlazeBatch } from './glaze.ts';

const base = [{ name: 'Wollastonite', amount: 32 }, { name: 'Silica', amount: 28 }, { name: 'Frit', amount: 40 }];
const extras = [{ name: 'Tin oxide', amount: 3 }, { name: 'Chrome oxide', amount: 0.02 }];
const input = { base, extras, batchG: 1000, containerG: 0, together: false };
const near = (list: number[]) => list.map(n => expect.closeTo(n, 6));

describe('glaze batches', () => {
  it('scales the base to the batch and adds extras on top', () => {
    const batch = calculateGlazeBatch(input);
    expect(batch.base.map(i => i.grams)).toEqual(near([320, 280, 400]));
    expect(batch.extras.map(i => i.grams)).toEqual(near([30, 0.2]));
    expect(batch.totalG).toBeCloseTo(1030.2, 6);
  });

  it('fills the batch even if the base does not add up to 100', () => {
    const batch = calculateGlazeBatch({ ...input, base: base.map(i => ({ ...i, amount: i.amount * 0.9 })), extras: [] });
    expect(batch.base.map(i => i.grams)).toEqual(near([320, 280, 400]));
    expect(batch.totalG).toBeCloseTo(1000, 6);
  });

  it('adds the container to each weight when weighed separately', () => {
    const batch = calculateGlazeBatch({ ...input, containerG: 250 });
    expect([...batch.base, ...batch.extras].map(i => i.scaleG)).toEqual(near([570, 530, 650, 280, 250.2]));
  });

  it('keeps a running total in one bucket', () => {
    const batch = calculateGlazeBatch({ ...input, containerG: 250, together: true });
    expect([...batch.base, ...batch.extras].map(i => i.scaleG)).toEqual(near([570, 850, 1250, 1280, 1280.2]));
  });
});
