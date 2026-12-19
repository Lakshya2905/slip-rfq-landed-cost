// Page formatter (spec section 11, slice 5): integer and string work only, never rounding. A bad value throws,
// so the page shows the error panel instead of a guess.
export function cents(c) {
  if (!Number.isSafeInteger(c) || c < 0) throw new TypeError('cents must be a non-negative safe integer');
  const s = String(c).padStart(3, '0');
  return '$' + s.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + s.slice(-2);
}
export function unitDollars(x) {
  if (typeof x !== 'number' || !Number.isFinite(x) || x < 0 || !/^\d+(\.\d{1,4})?$/.test(String(x))) throw new TypeError('unitDollars needs at most 4 decimals');
  const [w, f = ''] = String(x).split('.');
  return '$' + w.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + f.padEnd(4, '0');
}
export const int = (n) => { if (!Number.isSafeInteger(n)) throw new TypeError('not an integer'); return String(n); };
export const raw = (v) => String(v);
export const shortHash = (h) => String(h).slice(0, 8);
// Only an engine reason code is shown; any other error text could quote input.
export const code = (c) => (typeof c === 'string' && /^[A-Z_]{1,40}$/.test(c) ? c : 'UNKNOWN_ERROR');
