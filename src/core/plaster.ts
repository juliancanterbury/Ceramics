/** Plaster mould maths. No interface or storage code in here. Volumes are cm³ (= mL), weights are grams. */

export type LengthUnit = 'mm' | 'cm' | 'in';

const CM_PER_UNIT: Record<LengthUnit, number> = { mm: 0.1, cm: 1, in: 2.54 };

export type MouldShape =
  | { kind: 'box'; length: number; width: number; height: number }
  | { kind: 'cylinder'; diameter: number; height: number };

export interface MixProperties {
  /** kg of plaster per kg (or litre) of water. */
  plasterPerWater: number;
  /** cm³ of mixed plaster you get for each litre of water. */
  yieldCm3PerLitre: number;
}

export interface PlasterMixInput {
  shape: MouldShape;
  unit: LengthUnit;
  /** Space the model takes up inside the mould box. */
  modelCm3: number;
  /** Extra to mix for spills and what stays in the bucket. */
  wastePercent: number;
  mix: MixProperties;
}

export interface PlasterMixResult {
  mouldCm3: number;
  plasterCm3: number;
  plasterWithWasteCm3: number;
  waterG: number;
  plasterG: number;
  totalG: number;
}

export class CalculationError extends Error {}

function requirePositive(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) throw new CalculationError(`${name} must be more than zero.`);
}

function requireNotNegative(value: number, name: string): void {
  if (!Number.isFinite(value) || value < 0) throw new CalculationError(`${name} can't be negative.`);
}

export function mouldVolumeCm3(shape: MouldShape, unit: LengthUnit): number {
  const cm = CM_PER_UNIT[unit];
  requirePositive(shape.height, 'Height');
  if (shape.kind === 'box') {
    requirePositive(shape.length, 'Length');
    requirePositive(shape.width, 'Width');
    return shape.length * shape.width * shape.height * cm ** 3;
  }
  requirePositive(shape.diameter, 'Diameter');
  return Math.PI * (shape.diameter / 2) ** 2 * shape.height * cm ** 3;
}

const STEP_G = 10;

/** Weights for a volume of mixed plaster, in 10 g steps. Water rounds up so the mix never comes out short. */
export function weighOut(volumeCm3: number, mix: MixProperties): { waterG: number; plasterG: number; totalG: number } {
  requirePositive(volumeCm3, 'Volume');
  requirePositive(mix.plasterPerWater, 'Plaster ratio');
  requirePositive(mix.yieldCm3PerLitre, 'Yield');
  const exactWaterG = (volumeCm3 / mix.yieldCm3PerLitre) * 1000;
  // The tiny subtraction stops floating-point noise pushing an exact 500 g up to 510 g.
  const waterG = Math.ceil(exactWaterG / STEP_G - 1e-9) * STEP_G;
  const plasterG = Math.round((waterG * mix.plasterPerWater) / STEP_G + 1e-9) * STEP_G;
  return { waterG, plasterG, totalG: waterG + plasterG };
}

export function calculatePlasterMix(input: PlasterMixInput): PlasterMixResult {
  const mouldCm3 = mouldVolumeCm3(input.shape, input.unit);
  requireNotNegative(input.modelCm3, 'Model volume');
  requireNotNegative(input.wastePercent, 'Waste');
  if (input.modelCm3 >= mouldCm3) {
    throw new CalculationError('The model volume is as big as the mould box, so there is no room for plaster. Check both sizes.');
  }
  const plasterCm3 = mouldCm3 - input.modelCm3;
  const plasterWithWasteCm3 = plasterCm3 * (1 + input.wastePercent / 100);
  return { mouldCm3, plasterCm3, plasterWithWasteCm3, ...weighOut(plasterWithWasteCm3, input.mix) };
}
