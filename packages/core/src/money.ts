import type { Bps, Paisa } from './types.js';

export interface ParsedMoney {
  paisa: Paisa | null;
  hadPrecisionLoss: boolean;
  error?: string;
}

/**
 * Exact half-up rounding for positive or negative integers.
 * Example: roundHalfUp(25, 10) === 3, roundHalfUp(-25, 10) === -3.
 */
export function roundHalfUpDiv(numerator: number, denominator: number): number {
  if (denominator === 0) throw new Error('Division by zero');
  const sign = numerator < 0 !== denominator < 0 ? -1 : 1;
  const absNum = Math.abs(numerator);
  const absDen = Math.abs(denominator);
  const q = Math.floor(absNum / absDen);
  const r = absNum % absDen;
  return sign * (r * 2 >= absDen ? q + 1 : q);
}

/**
 * Parses Indian/standard rupee strings into integer paisa WITHOUT parseFloat * 100 drift.
 * Accepts: "1,25,000.50", "₹ 100.00", "(500.00)", "-42.5", "Rs. 1200", "100.125"
 */
export function parseRupeesToPaisa(input: string | number | null | undefined): ParsedMoney {
  if (input === null || input === undefined) {
    return { paisa: null, hadPrecisionLoss: false };
  }
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) {
      return { paisa: null, hadPrecisionLoss: false, error: 'Non-finite number' };
    }
    // Convert via fixed string to avoid float noise where possible
    return parseRupeesToPaisa(input.toString());
  }

  let s = input.trim();
  if (!s || s === '-' || s === '—' || s === 'N/A' || s.toLowerCase() === 'nil') {
    return { paisa: null, hadPrecisionLoss: false };
  }

  let negative = false;
  if (s.startsWith('(') && s.endsWith(')')) {
    negative = true;
    s = s.slice(1, -1).trim();
  }

  // Strip currency markers, whitespace, and thousands/Indian commas
  s = s
    .replace(/^(₹|rs\.?|inr)\s*/i, '')
    .replace(/,/g, '')
    .replace(/\s+/g, '');

  if (s.startsWith('-')) {
    negative = !negative;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  }

  const match = /^(\d+)(?:\.(\d+))?$/.exec(s);
  if (!match?.[1]) {
    return { paisa: null, hadPrecisionLoss: false, error: `Invalid amount "${input}"` };
  }

  const intPart = match[1];
  const fracPart = match[2] ?? '';
  let paisa = Number(intPart) * 100;
  let hadPrecisionLoss = false;

  if (fracPart.length === 1) {
    paisa += Number(fracPart) * 10;
  } else if (fracPart.length === 2) {
    paisa += Number(fracPart);
  } else if (fracPart.length > 2) {
    hadPrecisionLoss = !/^0+$/.test(fracPart.slice(2));
    const firstTwo = Number(fracPart.slice(0, 2));
    const thirdDigit = Number(fracPart[2] ?? '0');
    const roundUp = thirdDigit >= 5; // strict half-up
    paisa += firstTwo + (roundUp ? 1 : 0);
  }

  if (!Number.isSafeInteger(paisa)) {
    return { paisa: null, hadPrecisionLoss, error: `Amount exceeds safe integer range "${input}"` };
  }

  return { paisa: negative && paisa !== 0 ? -paisa : paisa, hadPrecisionLoss };
}

/**
 * Computes tax in integer paisa using basis points (e.g. 1800 = 18%).
 */
export function computeTaxPaisa(taxablePaisa: Paisa, rateBps: Bps): Paisa {
  return roundHalfUpDiv(taxablePaisa * rateBps, 10_000);
}

/**
 * Splits a tax total cleanly between CGST and SGST.
 * Odd single paisa is assigned to CGST so cgst + sgst === totalTax exactly.
 */
export function splitCgstSgst(totalTaxPaisa: Paisa): { cgst: Paisa; sgst: Paisa } {
  const half = Math.trunc(totalTaxPaisa / 2);
  const remainder = totalTaxPaisa - half * 2;
  return { cgst: half + remainder, sgst: half };
}

/**
 * Formats integer paisa as Indian rupee string, e.g. 12500050 -> "₹1,25,000.50".
 */
export function formatInr(paisa: Paisa, includeSymbol = true): string {
  const negative = paisa < 0;
  const abs = Math.abs(Math.trunc(paisa));
  const rupees = Math.floor(abs / 100);
  const paise = String(abs % 100).padStart(2, '0');

  const rStr = String(rupees);
  let formatted = rStr;
  if (rStr.length > 3) {
    const last3 = rStr.slice(-3);
    const rest = rStr.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
    formatted = `${rest},${last3}`;
  }

  const prefix = `${negative ? '-' : ''}${includeSymbol ? '₹' : ''}`;
  return `${prefix}${formatted}.${paise}`;
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n] ?? '';
  const t = Math.floor(n / 10);
  const o = n % 10;
  return `${TENS[t] ?? ''}${o ? ` ${ONES[o] ?? ''}` : ''}`.trim();
}

function integerToIndianWords(n: number): string {
  if (n === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  n %= 10_000_000;
  const lakh = Math.floor(n / 100_000);
  n %= 100_000;
  const thousand = Math.floor(n / 1_000);
  n %= 1_000;
  const hundred = Math.floor(n / 100);
  const rest = n % 100;

  if (crore) parts.push(`${integerToIndianWords(crore)} Crore`);
  if (lakh) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred) parts.push(`${ONES[hundred] ?? ''} Hundred`);
  if (rest) parts.push(twoDigitsToWords(rest));
  return parts.join(' ').trim();
}

/** Converts paisa to Indian words: 12500050 -> "Rupees One Lakh Twenty Five Thousand and Fifty Paise Only" */
export function paisaToIndianWords(paisa: Paisa): string {
  const negative = paisa < 0;
  const abs = Math.abs(Math.trunc(paisa));
  const rupees = Math.floor(abs / 100);
  const paise = abs % 100;
  const main = `Rupees ${integerToIndianWords(rupees)}`;
  const sub = paise > 0 ? ` and ${twoDigitsToWords(paise)} Paise` : '';
  return `${negative ? 'Minus ' : ''}${main}${sub} Only`;
}
