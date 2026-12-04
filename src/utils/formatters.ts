/**
 * Formats a numeric value into AUD currency format ($X,XXX).
 */
export function formatMoney(amount: number | string | null | undefined, forceSign = false): string {
  const val = Number(amount) || 0;
  const absFormatted = Math.abs(val).toLocaleString('en-AU', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  });

  if (val < 0) {
    return `-$${absFormatted}`;
  }
  if (val > 0 && forceSign) {
    return `+$${absFormatted}`;
  }
  return `$${absFormatted}`;
}

/**
 * Formats a decimal/percentage number into a standard percentage string.
 */
export function formatPercent(rate: number | string | null | undefined, decimals = 1): string {
  const val = Number(rate) || 0;
  return `${val.toFixed(decimals)}%`;
}
