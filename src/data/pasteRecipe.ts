import type { Ingredient } from '../core/glaze.ts';

export interface PastedRecipe {
  name: string;
  firing: string;
  notes: string;
  base: Ingredient[];
  extras: Ingredient[];
}

const NUMBER = /^\d+(?:[.,]\d+)?$/;
const toNumber = (text: string) => Number(text.replace(',', '.'));
const isNumber = (text: string | undefined): text is string => text !== undefined && NUMBER.test(text);

/**
 * Reads a recipe copied from a Glazy page, either the whole page or only its table, or a plain list with an ingredient and
 * its amount on each line. Returns undefined if it has no ingredients.
 */
export function readPastedRecipe(text: string): PastedRecipe | undefined {
  // Browsers copy the cells of a table with tabs or new lines between them, or both.
  const parts = text.split(/[\n\r\t]+/).map(p => p.trim()).filter(p => p !== '');
  const heading = parts.findIndex((p, i) => p === 'Material' && parts[i + 1] === 'Amount');

  const base: Ingredient[] = [];
  const extras: Ingredient[] = [];
  let baseIsDone = false;
  for (let i = heading === -1 ? 0 : heading + 2; i < parts.length; i++) {
    const part = parts[i];
    if (/^total base\b/i.test(part)) {
      baseIsDone = true;
      continue;
    }
    if (/^total\b/i.test(part)) break;
    // Only there once a batch size has been typed on Glazy.
    if (isNumber(part) || /^tare weight\b/i.test(part)) continue;
    const next = parts[i + 1];
    const oneLine = /^(.*\S)\s+(\d+(?:[.,]\d+)?)\s*(?:%|g)?$/.exec(part);
    const [name, amount] = isNumber(next) ? [part, toNumber(next)] : oneLine ? [oneLine[1], toNumber(oneLine[2])] : ['', 0];
    if (amount <= 0) continue;
    const onTop = name.startsWith('+');
    (baseIsDone || onTop ? extras : base).push({ name: name.replace(/^\+\s*/, ''), amount });
  }
  if (base.length === 0) return undefined;

  // On Glazy the recipe's number comes straight after its name, then the cone and the kiln atmosphere.
  const at = parts.findIndex((p, i) => i > 0 && /^#\d+$/.test(p));
  if (at === -1 || (heading !== -1 && at > heading)) return { name: '', firing: '', notes: '', base, extras };
  const cone = /^0?\d+½?(?:\s*[-–]\s*0?\d+½?)?$/.test(parts[at + 1] ?? '') ? `Cone ${parts[at + 1]}` : '';
  const atmosphere = parts.slice(at + 1, at + 4).find(p => /^(oxidation|reduction|neutral|wood|salt|soda|raku|luster)/i.test(p)) ?? '';
  const handle = parts.findIndex((p, i) => i > at && /^@\S+$/.test(p));
  const author = handle === -1 ? '' : ` by ${parts[handle - 1]}`;
  return {
    name: parts[at - 1],
    firing: [cone, atmosphere].filter(p => p !== '').join(', '),
    notes: `Glazy recipe${author}: https://glazy.org/recipes/${parts[at].slice(1)}`,
    base, extras,
  };
}
