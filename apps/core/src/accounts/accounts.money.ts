/**
 * Exact integer-cent BigInt helpers for `numeric(18, 2)` monetary strings.
 * Avoids floating-point drift when normalizing balances or computing summaries.
 */

export function parseDecimalToCents(value: string): bigint {
  const trimmed = value.trim();
  const isNegative = trimmed.startsWith('-');
  const unsigned = isNegative ? trimmed.slice(1) : trimmed;
  const [wholePart = '0', fracPart = ''] = unsigned.split('.');
  const paddedFrac = fracPart.padEnd(2, '0').slice(0, 2);
  const cents = BigInt(wholePart) * 100n + BigInt(paddedFrac);
  return isNegative && cents !== 0n ? -cents : cents;
}

export function formatCentsToDecimal(cents: bigint): string {
  const isNegative = cents < 0n;
  const abs = isNegative ? -cents : cents;
  const whole = abs / 100n;
  const fraction = (abs % 100n).toString().padStart(2, '0');
  return `${isNegative ? '-' : ''}${whole.toString()}.${fraction}`;
}

export function normalizeDecimal(value: string): string {
  return formatCentsToDecimal(parseDecimalToCents(value));
}
