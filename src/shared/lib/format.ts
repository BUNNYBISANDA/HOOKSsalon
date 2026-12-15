export function fmtPrice(price: number, plus?: boolean): string {
  return price.toLocaleString('en-US') + (plus ? '++' : '');
}
