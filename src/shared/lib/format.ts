export function fmtPrice(price: number, plus?: boolean): string {
  return price.toLocaleString('en-US') + (plus ? '++' : '');
}

/** "30 min", "1 hr 30 min". Units are passed in so the caller decides the language. */
export function fmtDuration(totalMin: number, hrUnit: string, minUnit: string): string {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} ${minUnit}`;
  return m === 0 ? `${h} ${hrUnit}` : `${h} ${hrUnit} ${m} ${minUnit}`;
}
