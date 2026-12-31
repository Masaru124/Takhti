'use client';

import { useMemo, useState } from 'react';
import { Download, AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import {
  PAYABLE_COLUMN_SPECS,
  autoMapColumns,
  computeGstinChecksum,
  detectHeaderRow,
  evaluatePayableAging,
  formatInr,
  parseIndianDate,
  parseRupeesToPaisa,
  type PayableRecord,
  type UdyamClass,
} from '@takhti/core';
import { FileDropzone } from '@/components/FileDropzone';
import { exportSafeCsv, exportSafeXlsx, parseSpreadsheetFile } from '@/lib/spreadsheet';

function mk(prefix14: string): string {
  return `${prefix14}${computeGstinChecksum(prefix14)}`;
}

const SAMPLE_PAYABLES: string[][] = [
  ['Supplier Name', 'Supplier GSTIN', 'Invoice No', 'Invoice Date', 'Acceptance Date', 'Written Agreement', 'Credit Days', 'Paid Date', 'Unpaid Amount', 'ITC Claimed', 'Udyam Class'],
  ['Shree Balaji Metals', mk('27AABCK1111B1Z'), 'SB-101', '10-01-2026', '12-01-2026', 'Yes', '45', '', '1,50,000.00', '27,000.00', 'MICRO'],
  ['Verma Logistics', mk('29AACCD2222C1Z'), 'VL-402', '01-06-2026', '01-06-2026', 'No', '15', '', '45,000.00', '8,100.00', 'SMALL'],
  ['Metro Packaging', '', 'MP-88', '20-02-2026', '20-02-2026', 'Yes', '45', '', '2,00,000.00', '36,000.00', 'MEDIUM'],
  ['Unknown Vendor Co', '', 'UV-12', '15-12-2026', '15-12-2026', 'No', '15', '', '18,000.00', '3,240.00', ''],
  ['Settled Supply Co', '', 'SS-09', '01-01-2026', '01-01-2026', 'Yes', '30', '25-01-2026', '0', '9,000.00', 'MICRO'],
];

function parseUdyam(raw: string): UdyamClass {
  const s = raw.trim().toUpperCase();
  if (s.includes('MICRO')) return 'MICRO';
  if (s.includes('SMALL')) return 'SMALL';
  if (s.includes('MED')) return 'MEDIUM';
  return 'UNKNOWN';
}

function matrixToPayables(rows: string[][]): PayableRecord[] {
  const detected = detectHeaderRow(rows);
  const map = autoMapColumns(detected.headers, PAYABLE_COLUMN_SPECS);
  const idx = (key: string) => (map[key] ? detected.headers.indexOf(map[key]!) : -1);
  const get = (cells: string[], key: string) => {
    const i = idx(key);
    return i >= 0 ? (cells[i] ?? '').trim() : '';
  };

  return detected.dataRows.map((cells, rowIndex) => ({
    rowIndex,
    sourceRowNumber: detected.headerRowIndex + 2 + rowIndex,
    supplierName: get(cells, 'supplierName') || `Row ${rowIndex + 1}`,
    supplierGstin: get(cells, 'supplierGstin') || null,
    invoiceNumber: get(cells, 'invoiceNumber'),
    invoiceDate: parseIndianDate(get(cells, 'invoiceDate')),
    acceptanceDate: parseIndianDate(get(cells, 'acceptanceDate')),
    agreedDueDays: get(cells, 'agreedDueDays') ? Number(get(cells, 'agreedDueDays')) : null,
    hasWrittenAgreement: ['Y', 'YES', 'TRUE'].includes(get(cells, 'hasWrittenAgreement').toUpperCase()),
    paidDate: parseIndianDate(get(cells, 'paidDate')),
    amountUnpaid: parseRupeesToPaisa(get(cells, 'amountUnpaid')).paisa ?? 0,
    itcClaimed: parseRupeesToPaisa(get(cells, 'itcClaimed')).paisa ?? 0,
    udyamClass: parseUdyam(get(cells, 'udyamClass')),
  }));
}

export function ItcAgingClient() {
  const [records, setRecords] = useState<PayableRecord[] | null>(null);
  const [fileName, setFileName] = useState('');
  const [asOfDate, setAsOfDate] = useState('2026-12-31');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleFile = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const parsed = await parseSpreadsheetFile(file);
      setRecords(matrixToPayables(parsed.rows));
      setFileName(file.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to parse payables file.');
    } finally {
      setBusy(false);
    }
  };

  const results = useMemo(() => {
    if (!records) return null;
    return evaluatePayableAging(records, asOfDate);
  }, [records, asOfDate]);

  const stats = useMemo(() => {
    if (!results) return null;
    let itcRiskPaisa = 0;
    let disallowRiskPaisa = 0;
    let itcOverdueCount = 0;
    let msmeOverdueCount = 0;
    for (const r of results) {
      if (r.itc180Status === 'OVERDUE_REVERSAL_DUE' || r.itc180Status === 'APPROACHING') {
        itcRiskPaisa += r.record.itcClaimed;
      }
      if (r.itc180Status === 'OVERDUE_REVERSAL_DUE') itcOverdueCount++;
      if (r.sec43bhStatus === 'DISALLOWED_MAR31' || r.sec43bhStatus === 'OVERDUE') {
        disallowRiskPaisa += r.record.amountUnpaid;
        msmeOverdueCount++;
      }
    }
    return { itcRiskPaisa, disallowRiskPaisa, itcOverdueCount, msmeOverdueCount };
  }, [results]);

  const exportHeaders = [
    'Supplier',
    'Invoice #',
    'Invoice Date',
    'Udyam Class',
    'Unpaid ₹',
    'ITC Claimed ₹',
    '180d Status',
    '180d Due Date',
    'Sec 43B(h) Status',
    '43B(h) Due Date',
    'Notes',
  ];

  const exportRows = () =>
    (results ?? []).map((r) => [
      r.record.supplierName,
      r.record.invoiceNumber,
      r.record.invoiceDate ?? '',
      r.record.udyamClass,
      (r.record.amountUnpaid / 100).toFixed(2),
      (r.record.itcClaimed / 100).toFixed(2),
      r.itc180Status,
      r.itc180DueDate ?? '',
      r.sec43bhStatus,
      r.sec43bhDueDate ?? '',
      r.findings.map((f) => `[${f.ruleId}] ${f.message}`).join(' | '),
    ]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-rule bg-surface p-4">
        <label className="space-y-1 text-xs">
          <span className="font-medium text-ink-secondary">As-of Date (for aging &amp; March 31 cutoff)</span>
          <input
            type="date"
            value={asOfDate}
            onChange={(e) => setAsOfDate(e.target.value)}
            className="block rounded-lg border border-rule bg-paper px-3 py-1.5 font-mono-data text-xs text-ink"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setAsOfDate('2026-03-31')}
            className="rounded-md border border-rule bg-paper px-2.5 py-1.5 text-xs text-ink hover:border-brass"
          >
            Mar 31, 2026
          </button>
          <button
            type="button"
            onClick={() => setAsOfDate('2027-03-31')}
            className="rounded-md border border-rule bg-paper px-2.5 py-1.5 text-xs text-ink hover:border-brass"
          >
            Mar 31, 2027
          </button>
        </div>
      </div>

      <FileDropzone
        accept=".csv,.xlsx,.xls"
        hint="Drop payables CSV/XLSX with invoice date, unpaid amount, ITC claimed, and Udyam class."
        busy={busy}
        onFile={handleFile}
        onSample={() => {
          setRecords(matrixToPayables(SAMPLE_PAYABLES));
          setFileName('sample-payables.csv');
          setError(null);
        }}
        sampleLabel="Try with sample payables"
      />

      {error && (
        <div className="rounded-lg border border-vermilion/30 bg-vermilion/5 px-3.5 py-2.5 text-xs text-vermilion">
          {error}
        </div>
      )}

      {results && stats && (
        <section className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-rule bg-surface p-3.5">
              <div className="text-[11px] text-ink-secondary">Bills Checked ({fileName})</div>
              <div className="mt-1 font-mono-data text-xl font-semibold">{results.length}</div>
            </div>
            <div className="rounded-xl border border-rule bg-surface p-3.5">
              <div className="text-[11px] text-vermilion">180d ITC Reversal Due</div>
              <div className="mt-1 font-mono-data text-xl font-semibold text-vermilion">
                {stats.itcOverdueCount}
              </div>
            </div>
            <div className="rounded-xl border border-rule bg-surface p-3.5">
              <div className="text-[11px] text-warn">ITC at Risk (≥150d)</div>
              <div className="mt-1 font-mono-data text-base font-semibold text-warn">
                {formatInr(stats.itcRiskPaisa)}
              </div>
            </div>
            <div className="rounded-xl border border-rule bg-surface p-3.5">
              <div className="text-[11px] text-vermilion">43B(h) Overdue ({stats.msmeOverdueCount})</div>
              <div className="mt-1 font-mono-data text-base font-semibold text-vermilion">
                {formatInr(stats.disallowRiskPaisa)}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => exportSafeCsv('takhti-aging-watchlist.csv', exportHeaders, exportRows())}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-brass"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() =>
                void exportSafeXlsx('takhti-aging-watchlist.xlsx', 'Aging', exportHeaders, exportRows())
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-paper hover:opacity-90"
            >
              <Download className="h-3.5 w-3.5" />
              Export XLSX
            </button>
          </div>

          <div className="overflow-x-auto rounded-xl border border-rule bg-surface">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead className="border-b border-rule bg-sunk/70 text-[11px] uppercase tracking-wider text-ink-secondary">
                <tr>
                  <th className="px-3 py-2.5">Supplier / Inv #</th>
                  <th className="px-3 py-2.5">Udyam</th>
                  <th className="px-3 py-2.5 text-right">Unpaid ₹</th>
                  <th className="px-3 py-2.5 text-right">ITC ₹</th>
                  <th className="px-3 py-2.5">180d ITC</th>
                  <th className="px-3 py-2.5">Sec 43B(h)</th>
                  <th className="px-3 py-2.5">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule/70">
                {results.map((r) => (
                  <tr key={`${r.record.rowIndex}-${r.record.invoiceNumber}`} className="align-top hover:bg-paper/70">
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-ink">{r.record.supplierName}</div>
                      <div className="font-mono-data text-[10px] text-ink-muted">
                        {r.record.invoiceNumber} · {r.record.invoiceDate ?? 'no date'}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 font-mono-data text-[11px]">{r.record.udyamClass}</td>
                    <td className="px-3 py-2.5 text-right font-mono-data">
                      {formatInr(r.record.amountUnpaid)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-data">
                      {formatInr(r.record.itcClaimed)}
                    </td>
                    <td className="px-3 py-2.5">
                      {r.itc180Status === 'OVERDUE_REVERSAL_DUE' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-vermilion/10 px-2 py-0.5 text-[11px] font-medium text-vermilion">
                          <XCircle className="h-3 w-3" /> Overdue ({r.daysSinceInvoice}d)
                        </span>
                      ) : r.itc180Status === 'APPROACHING' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-warn/10 px-2 py-0.5 text-[11px] font-medium text-warn">
                          <AlertTriangle className="h-3 w-3" /> {r.daysSinceInvoice}d
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-ok/10 px-2 py-0.5 text-[11px] font-medium text-ok">
                          <CheckCircle2 className="h-3 w-3" /> {r.itc180Status}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          r.sec43bhStatus === 'DISALLOWED_MAR31'
                            ? 'bg-vermilion/10 text-vermilion'
                            : r.sec43bhStatus === 'OVERDUE' || r.sec43bhStatus === 'APPROACHING'
                              ? 'bg-warn/10 text-warn'
                              : r.sec43bhStatus === 'CHECK_UDYAM'
                                ? 'bg-info/10 text-info'
                                : 'bg-sunk text-ink-secondary'
                        }`}
                      >
                        {r.sec43bhStatus.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="max-w-xs px-3 py-2.5 text-[11px] text-ink-secondary">
                      {r.findings.length === 0 ? '—' : r.findings.map((f) => f.message).join(' ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
