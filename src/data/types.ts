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

/** A saved mould. Weights are not stored: they are worked out again from the mix. */
export interface SavedMould extends SavedRecord {
  name: string;
  shape: MouldShape;
  unit: LengthUnit;
  modelCm3: number;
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
