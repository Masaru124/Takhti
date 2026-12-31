/**
 * Deterministic invoice number normalization for GSTR-2B / IMS reconciliation.
 * Preserves literal numeric strings like "2627" — only strips delimited FY patterns.
 */
export interface NormalizedInvoiceKey {
  normalized: string;
  numericTail: string;
}

const DELIMITED_FY_SEGMENT = /(?:^|[/\\\-_.\s])(?:FY\s*)?(?:20\d{2}[-/]\d{2}|20\d{2}\d{2}|[12]\d[-/][123]\d)(?=[/\\\-_.\s]|$)/gi;

export function normalizeInvoiceNumber(
  raw: string,
  options: { ignoreLeadingZeros?: boolean; stripFinancialYearPrefix?: boolean } = {},
): NormalizedInvoiceKey {
  const ignoreLeadingZeros = options.ignoreLeadingZeros ?? true;
  const stripFy = options.stripFinancialYearPrefix ?? true;

  let working = raw.trim().toUpperCase();
  if (stripFy && /[/\\\-_.\s]/.test(working)) {
    // Only strip FY tokens when delimiters exist so standalone "2627" is never corrupted.
    working = working.replace(DELIMITED_FY_SEGMENT, '/');
  }

  let compact = working.replace(/[/\\\-_.\s]+/g, '');
  if (!compact) compact = raw.trim().toUpperCase();

  if (ignoreLeadingZeros) {
    // Strip ONLY leading zeros at the start of a numeric run (never middle/trailing zeros like 100 or 1001!)
    compact = compact.replace(/(^|\D)0+(\d+)/g, '$1$2');
  }

  const tailMatch = /(\d+)$/.exec(compact);
  const numericTail = tailMatch?.[1] ? tailMatch[1].replace(/^0+(\d+)/, '$1') : '';

  return { normalized: compact, numericTail };
}
