import Papa from 'papaparse';
import {
  MAX_ROW_COUNT,
  MAX_UPLOAD_BYTES,
  buildSafeCsv,
  neutralizeSpreadsheetCell,
} from '@takhti/core';

export interface ParsedTableResult {
  fileName: string;
  fileSizeBytes: number;
  sheetNames: string[];
  rows: string[][];
}

function cellToString(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return String(val);
}

/**
 * Parses CSV/XLSX/XLS strictly inside browser RAM with hard size (25 MB) and row (100k) caps.
 * SheetJS (0.20.3 vendored tarball) is lazy-loaded only when an Excel file is dropped.
 */
export async function parseSpreadsheetFile(file: File): Promise<ParsedTableResult> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error(
      `File "${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB (max 25 MB). Split it by month or quarter.`,
    );
  }

  const lower = file.name.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.tsv') || lower.endsWith('.txt')) {
    const text = await file.text();
    const parsed = Papa.parse<string[]>(text, {
      skipEmptyLines: false,
      dynamicTyping: false,
    });
    if (parsed.data.length > MAX_ROW_COUNT) {
      throw new Error(`File has ${parsed.data.length} rows (max ${MAX_ROW_COUNT}). Split it before uploading.`);
    }
    return {
      fileName: file.name,
      fileSizeBytes: file.size,
      sheetNames: ['CSV'],
      rows: parsed.data.map((r) => (Array.isArray(r) ? r.map(cellToString) : [])),
    };
  }

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const buf = await file.arrayBuffer();
    const XLSX = await import('xlsx');
    const wb = XLSX.read(buf, { type: 'array', raw: false, cellDates: false });
    const firstSheetName = wb.SheetNames[0];
    if (!firstSheetName) {
      throw new Error('Spreadsheet contains no sheets.');
    }
    const ws = wb.Sheets[firstSheetName];
    if (!ws) {
      throw new Error('First worksheet could not be read.');
    }
    const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: '',
      blankrows: true,
      raw: false,
    });
    if (matrix.length > MAX_ROW_COUNT) {
      throw new Error(`Sheet has ${matrix.length} rows (max ${MAX_ROW_COUNT}). Split it before uploading.`);
    }
    return {
      fileName: file.name,
      fileSizeBytes: file.size,
      sheetNames: wb.SheetNames,
      rows: matrix.map((r) => (Array.isArray(r) ? r.map(cellToString) : [])),
    };
  }

  throw new Error('Unsupported format. Please upload .xlsx, .xls, or .csv.');
}

export function downloadTextFile(content: string, fileName: string, mimeType: string): void {
  const safeName = fileName.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 80) || 'export.csv';
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportSafeCsv(
  fileName: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
): void {
  const csv = buildSafeCsv(headers, rows);
  downloadTextFile(csv, fileName, 'text/csv;charset=utf-8;');
}

/**
 * Exports XLSX with explicit string cell typing ('s') and formula neutralization (TKT-SEC-001).
 */
export async function exportSafeXlsx(
  fileName: string,
  sheetName: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>,
): Promise<void> {
  const XLSX = await import('xlsx');
  const aoa: Array<Array<string | number | boolean>> = [
    headers.map((h) => neutralizeSpreadsheetCell(h)),
    ...rows.map((r) =>
      r.map((val) => {
        if (val === null || val === undefined) return '';
        if (typeof val === 'number' || typeof val === 'boolean') return val;
        return neutralizeSpreadsheetCell(val);
      }),
    ),
  ];

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  // Enforce string type on every text cell so Excel never evaluates formulas
  for (const [addr, cell] of Object.entries(ws)) {
    if (addr.startsWith('!')) continue;
    const c = cell as { t?: string; v?: unknown };
    if (typeof c.v === 'string') {
      c.t = 's';
    }
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31) || 'Sheet1');
  const data = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const safeName = fileName.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 80) || 'export.xlsx';
  const blob = new Blob([data], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
