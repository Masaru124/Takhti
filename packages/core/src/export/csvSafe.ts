/**
 * Formula-injection neutralization for all CSV and XLSX exports (TKT-SEC-001).
 * Prevents Excel / LibreOffice from executing untrusted cells starting with =, +, -, @, \t, \r.
 */
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function neutralizeSpreadsheetCell(value: string): string {
  if (!value) return '';
  return FORMULA_PREFIX.test(value) ? `'${value}` : value;
}

export function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  const safe = neutralizeSpreadsheetCell(value);
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildSafeCsv(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
): string {
  const headerLine = headers.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) => row.map(escapeCsvCell).join(','));
  // Add UTF-8 BOM so Excel opens Indian ₹ symbols cleanly
  return `\uFEFF${[headerLine, ...dataLines].join('\r\n')}\r\n`;
}
