import type { LengthUnit, MixProperties, MouldShape } from '../core/plaster.ts';

/** Every saved record has these two, so devices can be synced later. */
export interface SavedRecord {
  id: string;
  /** ISO date and time of the last change. */
  modifiedAt: string;
}

export interface PlasterMix extends SavedRecord, MixProperties {
  name: string;
}

/** A 3D model of the piece. The shape itself is kept separately, under `id`, because it is large. */
export interface PieceModel {
  id: string;
  fileName: string;
  /** How many millimetres one unit in the file is. */
  mmPerUnit: number;
  /** Quarter turns that stand the piece up. See Rotation in core/mesh.ts. */
  rotation: number[];
  /** Count the inside of a hollow piece as part of the model, as for slip casting. */
  fillInside: boolean;
  /** Left to right, front to back, and height, once stood up. */
  sizeMm: number[];
  /** From the middle to the furthest point sideways. */
  radiusMm: number;
  solidCm3: number;
  insideCm3: number;
}

/** A saved mould. Weights are not stored: they are worked out again from the mix. */
export interface SavedMould extends SavedRecord {
  name: string;
  shape: MouldShape;
  unit: LengthUnit;
  /** Includes the inside of a hollow piece. */
  modelCm3: number;
  model?: PieceModel;
  wastePercent: number;
  mixId: string;
}

export interface CeramicsData {
  schemaVersion: 1;
  plasterMixes: PlasterMix[];
  moulds: SavedMould[];
  /** What was deleted and when, so other devices remove it too instead of bringing it back. */
  deleted: SavedRecord[];
}
