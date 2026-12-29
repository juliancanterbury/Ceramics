import { analysisTotal, isOxide, OXIDES, type Analysis } from '../core/umf.ts';

export interface PastedMaterial { name: string; analysis: Analysis }

const cells = (text: string) => text.normalize('NFKC').split(/[\n\r\t]+/).map(p => p.trim()).filter(p => p !== '');

/** Rounding in what was copied can take a pure material slightly over 100%. */
function tidy(analysis: Analysis): Analysis {
  const scale = Math.min(1, 100 / analysisTotal(analysis));
  return Object.fromEntries(Object.entries(analysis).map(([oxide, percent]) => [oxide, Number((percent * scale).toFixed(2))]));
}

/**
 * Reads the analysis table from a Glazy page. On a material's page it gives that material. On a recipe's page each line is
 * what one ingredient adds to the whole recipe, so the material's own make-up is worked back from that.
 */
export function readAnalysisTable(text: string): PastedMaterial[] {
  const parts = cells(text);
  const isHeading = (part: string | undefined) => part !== undefined && (isOxide(part) || part === 'LOI');
  const start = parts.findIndex((p, i) => p === 'Material' && isHeading(parts[parts[i + 1] === 'Amount' ? i + 2 : i + 1]));
  if (start === -1) return [];
  const hasAmount = parts[start + 1] === 'Amount';
  let at = start + (hasAmount ? 2 : 1);
  const columns: string[] = [];
  while (isHeading(parts[at])) columns.push(parts[at++]);

  const rows: { name: string; amount: number; values: number[] }[] = [];
  const width = columns.length + (hasAmount ? 1 : 0);
  for (; at + width < parts.length && !/^total\b/i.test(parts[at]); at += width + 1) {
    const values = parts.slice(at + 1, at + 1 + width).map(v => (v === '-' ? 0 : Number(v)));
    if (values.some(Number.isNaN)) break;
    rows.push({ name: parts[at], amount: hasAmount ? values[0] : 100, values: hasAmount ? values.slice(1) : values });
  }
  // Without its last lines the table can't be worked back from, as the whole recipe's weight isn't known.
  if (hasAmount && !/^total\b/i.test(parts[at] ?? '')) return [];
  // The recipe's lines are percentages of everything in it, colourants included.
  const whole = hasAmount ? rows.reduce((sum, r) => sum + r.amount, 0) : 100;
  return rows.filter(r => r.amount > 0).map(({ name, amount, values }) => {
    const analysis: Analysis = {};
    columns.forEach((oxide, i) => { if (isOxide(oxide) && values[i] > 0) analysis[oxide] = (values[i] * whole) / amount; });
    return { name, analysis: tidy(analysis) };
  }).filter(m => analysisTotal(m.analysis) > 0);
}

const byLowerCase = new Map(OXIDES.map(o => [o.toLowerCase(), o]));

/** Reads a typed analysis such as "SiO2 46.5, Al2O3 2". Throws, saying why, if it doesn't make sense. */
export function readTypedAnalysis(text: string): Analysis {
  const analysis: Analysis = {};
  for (const [, name, amount] of text.normalize('NFKC').matchAll(/([a-z][a-z0-9]*)(?:\s*[:=]\s*|\s+)(\d+(?:[.,]\d+)?)/gi)) {
    if (name.toLowerCase() === 'loi') continue;
    const oxide = byLowerCase.get(name.toLowerCase());
    if (!oxide) throw new Error(`"${name}" isn't an oxide the app knows.`);
    const percent = Number(amount.replace(',', '.'));
    if (percent > 0) analysis[oxide] = percent;
  }
  const total = analysisTotal(analysis);
  if (total === 0) throw new Error('Enter each oxide and its percentage, such as SiO2 46.5, Al2O3 2.');
  if (total > 102) throw new Error(`That adds up to ${total.toFixed(1)}%. It can't be more than 100%.`);
  return tidy(analysis);
}

export const writeAnalysis = (analysis: Analysis) =>
  OXIDES.filter(o => analysis[o] !== undefined).map(o => `${o} ${analysis[o]}`).join(', ');
