/** How the 3D view is set up, so a shared mould can open just as its owner left it. */

export type Shown = 'both' | 'piece' | 'mould';
export type CutDirection = 'off' | 'front' | 'side' | 'level';
/** What the section cut goes through, when both are shown. */
export type CutThrough = 'both' | 'mould';

/** Where the viewer is, in terms that suit any size of screen and mould. */
export interface ViewAngle {
  /** Direction from the mould to the viewer. */
  from: number[];
  /** Distance, where 1 is just far enough to see everything. */
  distance: number;
  /** How far the view has been slid off the middle, as a share of the mould's size. */
  shift: number[];
}

export interface SavedView {
  shown: Shown;
  cut: CutDirection;
  through: CutThrough;
  /** 0 to 100 across the mould. */
  position: number;
  angle?: ViewAngle;
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isPoint = (v: unknown): v is number[] => Array.isArray(v) && v.length === 3 && v.every(isNumber);

function isAngle(v: unknown): v is ViewAngle {
  if (typeof v !== 'object' || v === null) return false;
  const { from, distance, shift } = v as Record<string, unknown>;
  return isPoint(from) && Math.hypot(...from) > 0.01 && isNumber(distance) && distance > 0 && isPoint(shift);
}

export function isView(v: unknown): v is SavedView {
  if (typeof v !== 'object' || v === null) return false;
  const { shown, cut, through, position, angle } = v as Record<string, unknown>;
  return ['both', 'piece', 'mould'].includes(shown as string) && ['off', 'front', 'side', 'level'].includes(cut as string)
    && ['both', 'mould'].includes(through as string) && isNumber(position) && position >= 0 && position <= 100
    && (angle === undefined || isAngle(angle));
}
