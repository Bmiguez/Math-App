// Parsing and formatting of numbers in Brazilian Portuguese conventions.

const SUFFIXES = [
  { re: /(bi|bilh[oõ]es|bilh[aã]o)$/i, mult: 1e9 },
  { re: /(mi|milh[oõ]es|milh[aã]o|mm)$/i, mult: 1e6 },
  { re: /(k|mil)$/i, mult: 1e3 },
];

/**
 * Parses user input such as "1.234,56", "1234.5", "R$ 2,5 mi", "15k", "37,5%".
 * Returns a finite number or null.
 */
export function parseNumber(raw) {
  if (raw == null) return null;
  let s = String(raw).trim().toLowerCase().replace(/r\$/g, '').replace(/\s+/g, '');
  if (!s) return null;
  s = s.replace(/%$/, '');

  let mult = 1;
  for (const { re, mult: m } of SUFFIXES) {
    if (re.test(s)) {
      mult = m;
      s = s.replace(re, '');
      break;
    }
  }

  let negative = false;
  if (s.startsWith('-') || s.startsWith('−')) {
    negative = true;
    s = s.slice(1);
  }
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;

  if (s.includes(',')) {
    // Comma is the decimal separator; dots are thousand separators.
    if (s.split(',').length > 2) return null;
    s = s.replace(/\./g, '').replace(',', '.');
  } else {
    const parts = s.split('.');
    if (parts.length > 2) {
      // "1.234.567" -> thousands separators
      s = parts.join('');
    } else if (parts.length === 2 && parts[1].length === 3 && parts[0] !== '0' && parts[0] !== '') {
      // "1.500" -> 1500 (pt-BR thousands); "0.500" stays decimal
      s = parts.join('');
    }
  }

  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return (negative ? -n : n) * mult;
}

const nfCache = new Map();
function nf(min, max) {
  const key = `${min}-${max}`;
  if (!nfCache.has(key)) {
    nfCache.set(key, new Intl.NumberFormat('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max }));
  }
  return nfCache.get(key);
}

/** Formats a plain number: 1234.5 -> "1.234,5" */
export function fmt(n, maxDecimals = 2) {
  if (!Number.isFinite(n)) return '—';
  return nf(0, maxDecimals).format(roundTo(n, maxDecimals));
}

/** Formats money: 1234.5 -> "R$ 1.234,50" (cents omitted when integral). */
export function money(n) {
  if (!Number.isFinite(n)) return '—';
  const r = roundTo(n, 2);
  const digits = Number.isInteger(r) ? 0 : 2;
  return `R$ ${nf(digits, digits).format(r)}`;
}

/** Compact money for large numbers: 2_500_000 -> "R$ 2,5 mi" */
export function moneyCompact(n) {
  const abs = Math.abs(n);
  if (abs >= 1e9) return `R$ ${fmt(n / 1e9, 2)} bi`;
  if (abs >= 1e6) return `R$ ${fmt(n / 1e6, 2)} mi`;
  return money(n);
}

export function pct(n, maxDecimals = 1) {
  return `${fmt(n, maxDecimals)}%`;
}

export function roundTo(n, decimals) {
  const f = 10 ** decimals;
  return Math.round((n + Number.EPSILON * Math.sign(n)) * f) / f;
}

/** Rounds to a multiple of `step` (e.g. 1e4). */
export function roundStep(n, step) {
  return Math.round(n / step) * step;
}

export function formatMs(ms) {
  if (!Number.isFinite(ms)) return '—';
  return `${fmt(ms / 1000, 1)}s`;
}
