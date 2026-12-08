const DECIMAL_FORMATTER = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatCurrency(amount: string | number, currency: string): string {
  const numericAmount = typeof amount === 'number' ? amount : Number(amount);
  const normalizedCurrency = currency.trim().toUpperCase();

  if (!Number.isFinite(numericAmount)) {
    return normalizedCurrency ? `${normalizedCurrency} ${String(amount)}` : String(amount);
  }

  if (/^[A-Z]{3}$/.test(normalizedCurrency)) {
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: normalizedCurrency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(numericAmount);
    } catch {
      // Fall back for non-standard 3-letter currency codes
    }
  }

  const formattedNumber = DECIMAL_FORMATTER.format(numericAmount);
  return normalizedCurrency ? `${normalizedCurrency} ${formattedNumber}` : formattedNumber;
}
