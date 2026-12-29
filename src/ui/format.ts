/** Reads a typed number, accepting a decimal comma. Empty or unreadable text gives NaN. */
export function parseNumber(text: string): number {
  const cleaned = text.trim().replace(',', '.');
  return cleaned === '' ? NaN : Number(cleaned);
}

export const kilos = (grams: number) => (grams / 1000).toFixed(2);
export const cm3 = (volume: number) => `${Math.round(volume).toLocaleString('en-AU')} cm³`;
