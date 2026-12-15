/** Thai phone helpers: mobile 06/08/09 + 8 digits, landline 02–07 + 7 digits. Accepts +66 / 66 prefix. */
export function normalizePhone(input: string): string {
  let d = input.replace(/[\s\-().]/g, '');
  if (d.startsWith('+66')) d = '0' + d.slice(3);
  else if (/^66\d{8,9}$/.test(d)) d = '0' + d.slice(2);
  return d;
}

export function isValidThaiPhone(input: string): boolean {
  const d = normalizePhone(input);
  return /^0[689]\d{8}$/.test(d) || /^0[2-57]\d{7}$/.test(d);
}

export function formatPhone(input: string): string {
  const d = normalizePhone(input);
  if (/^0[689]\d{8}$/.test(d)) return `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}`;
  if (/^0[2-57]\d{7}$/.test(d)) return `${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}`;
  return input;
}
