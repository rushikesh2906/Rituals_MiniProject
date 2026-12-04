/**
 * Integer-paise fee splitting (FR-GRP-06).
 * Example: 10000 paise / 3 -> [3334, 3333, 3333]; sum strictly equals original fee.
 */
export function splitIntegerPaise(totalPaise, count) {
  if (!Number.isInteger(count) || count <= 0) return [];
  const safeTotal = Math.max(0, Math.round(totalPaise));
  const base = Math.floor(safeTotal / count);
  const remainder = safeTotal % count;
  return Array.from({ length: count }, (_, idx) => (idx < remainder ? base + 1 : base));
}
