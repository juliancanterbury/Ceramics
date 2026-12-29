/** One line of a recipe. Amounts are parts, usually out of 100, not grams. */
export interface Ingredient { name: string; amount: number }

export interface WeighedIngredient {
  name: string;
  grams: number;
  /** What the scale shows once this one is in. */
  scaleG: number;
}

export interface GlazeBatch {
  base: WeighedIngredient[];
  extras: WeighedIngredient[];
  /** Everything dry, with what is added on top. */
  totalG: number;
}

export interface GlazeBatchInput {
  base: Ingredient[];
  /** Colourants and so on, given as a percentage of the base and added on top of it. */
  extras: Ingredient[];
  /** Dry weight of the base. */
  batchG: number;
  /** Weight of the empty container, if the scale isn't zeroed with it on. */
  containerG: number;
  /** All into one container without zeroing the scale in between. */
  together: boolean;
}

export const totalOf = (ingredients: Ingredient[]) => ingredients.reduce((sum, i) => sum + i.amount, 0);

/** Scales the base to the batch weight, whatever its amounts add up to. Extras scale with it and make the total heavier. */
export function calculateGlazeBatch({ base, extras, batchG, containerG, together }: GlazeBatchInput): GlazeBatch {
  const gramsPerPart = batchG / totalOf(base);
  let inContainer = 0;
  const weigh = ({ name, amount }: Ingredient): WeighedIngredient => {
    const grams = amount * gramsPerPart;
    inContainer = together ? inContainer + grams : grams;
    return { name, grams, scaleG: containerG + inContainer };
  };
  return { base: base.map(weigh), extras: extras.map(weigh), totalG: (totalOf(base) + totalOf(extras)) * gramsPerPart };
}
