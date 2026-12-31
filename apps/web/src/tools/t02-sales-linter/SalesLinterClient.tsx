'use client';

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Info,
  XCircle,
} from 'lucide-react';
import {
  SALES_COLUMN_SPECS,
  autoMapColumns,
  computeGstinChecksum,
  detectHeaderRow,
  formatInr,
  getStateOptions,
  lintSalesRegister,
  parseIndianDate,
  parseRupeesToPaisa,
  resolveStateCode,
  type DocType,
  type SalesInvoiceRecord,
  type SupplyType,
  type TurnoverTier,
} from '@takhti/core';
import { FileDropzone } from '@/components/FileDropzone';
import { exportSafeCsv, exportSafeXlsx, parseSpreadsheetFile } from '@/lib/spreadsheet';

function mk(prefix14: string): string {
  return `${prefix14}${computeGstinChecksum(prefix14)}`;
}

const SAMPLE_ROWS: string[][] = [
  ['Apex Consulting LLP — Sales Register'],
  ['Period: Apr 2026 to Jun 2026 (Anonymized Sample)'],
  [],
  [
    'Invoice No',
    'Invoice Date',
    'Doc Type',
    'Recipient GSTIN',
    'Customer Name',
    'Customer Address',
    'Place of Supply',
    'Supply Type',
    'HSN/SAC',
    'GST Rate %',
    'Taxable Value',
    'IGST',
    'CGST',
    'SGST',
    'Cess',
    'Invoice Value',
  ],
  [
    'INV/26-27/101',
    '05-04-2026',
    'INV',
    mk('27AABCK1111B1Z'),
    'Kaveri Plastics',
    'Pune, MH',
    '27',
    'B2B',
    '9983',
    '18',
    '50,000.00',
    '0',
    '4,500.00',
    '4,500.00',
    '0',
    '59,000.00',
  ],
  [
    'INV/26-27/102',
    '12-04-2026',
    'INV',
    mk('29AACCD2222C1Z'),
    'Deccan Systems',
    'Bengaluru, KA',
    '29',
    'B2B',
    '9983',
    '18',
    '40,000.00',
    '0', // Bug: inter-state charged CGST/SGST (TKT-POS-001)
    '3,600.00',
    '3,600.00',
    '0',
    '47,200.00',
  ],
  [
    'INV/26-27/104', // Bug: skipped 103 (TKT-INV-004)
    '19-04-2026',
    'INV',
    '27AAPFU0939F1ZA', // Bug: bad Mod-36 checksum (TKT-GSTIN-004)
    'Mehta Packaging',
    'Mumbai, MH',
    '27',
    'B2B',
    '48', // Bug: 2-digit HSN (TKT-HSN-001)
    '18',
    '20,000.00',
    '0',
    '1,800.00',
    '1,800.00',
    '0',
    '23,500.00', // Bug: arithmetic mismatch (TKT-TAX-001)
  ],
  [
    'INV/26-27/105',
    '28-04-2026',
    'INV',
    '',
    'Walk-in Retail',
    '', // Bug: B2C >= ₹50k missing address (TKT-INV-006)
    '27',
    'B2C',
    '9983',
    '18',
    '50,000.00',
    '0',
    '4,500.00',
    '4,500.00',
    '0',
    '59,000.00',
  ],
  [
    'INV/26-27/106',
    '04-05-2026',
    'INV',
    mk('24AADCS3333D1Z'),
    'Sabarmati Exports',
    'Ahmedabad, GJ',
    '24',
    'B2B',
    '847130',
    '18',
    '1,00,000.00',
    '18,000.00',
    '0',
    '0',
    '0',
    '1,18,000.00',
  ],
];

function parseDocType(rawDocType: string, rawSupplyType: string, invoiceNo: string): DocType {
  const s = rawDocType.trim().toUpperCase();
  const sup = rawSupplyType.trim().toUpperCase();
  const inv = invoiceNo.trim().toUpperCase();
  if (s.includes('CR') || s.includes('CREDIT') || sup === 'CDNR' || sup === 'CDNUR') return 'CRN';
  if (s.includes('DR') || s.includes('DEBIT')) return 'DRN';
  if (s.includes('BOS') || s.includes('BILL OF SUPPLY')) return 'BOS';
  if (!s && /^(CN|CRN)[/-]/.test(inv)) return 'CRN';
  if (!s && /^(DN|DRN)[/-]/.test(inv)) return 'DRN';
  return 'INV';
}

function parseSupplyType(raw: string, hasGstin: boolean): SupplyType {
  const s = raw.trim().toUpperCase();
  if (s.includes('EXP')) return 'EXPORT';
  if (s.includes('SEZ')) return 'SEZ';
  if (s.includes('DEEM')) return 'DEEMED_EXPORT';
  if (s.includes('B2C') || s.includes('UNREG')) return 'B2C';
  if (s.includes('B2B') || hasGstin) return 'B2B';
  return 'B2C';
}

export function SalesLinterClient() {
  const states = useMemo(() => getStateOptions(), []);
  const [rawRows, setRawRows] = useState<string[][] | null>(null);
  const [fileName, setFileName] = useState('');
  const [headerRowIndex, setHeaderRowIndex] = useState(0);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [supplierState, setSupplierState] = useState('27');
  const [turnoverTier, setTurnoverTier] = useState<TurnoverTier>('UP_TO_5CR');
  const [fyStartYear, setFyStartYear] = useState(2026);
  const [lineItemMode, setLineItemMode] = useState(false);
  const [ecommerceTcsMode, setEcommerceTcsMode] = useState(false);
  const [severityFilter, setSeverityFilter] = useState<'all' | 'error' | 'warning' | 'info'>('all');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadMatrix = (rows: string[][], name: string) => {
    const detected = detectHeaderRow(rows);
    setRawRows(rows);
    setFileName(name);
    setHeaderRowIndex(detected.headerRowIndex);
    setMapping(autoMapColumns(detected.headers, SALES_COLUMN_SPECS));
    setError(null);
  };

  const handleFile = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const parsed = await parseSpreadsheetFile(file);
      if (parsed.rows.length === 0) {
        setError('No rows found in uploaded file.');
        return;
      }
      loadMatrix(parsed.rows, parsed.fileName);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to parse file.');
    } finally {
      setBusy(false);
    }
  };

  const headers = useMemo(() => {
    if (!rawRows) return [];
    const row = rawRows[headerRowIndex] ?? [];
    return row.map((h, i) => h.trim() || `Column ${i + 1}`);
  }, [rawRows, headerRowIndex]);

  const dataRows = useMemo(() => {
    if (!rawRows) return [];
    return rawRows
      .slice(headerRowIndex + 1)
      .map((cells, offset) => ({ cells, sourceRowNumber: headerRowIndex + 2 + offset }))
      .filter(({ cells }) => cells.some((c) => c.trim() !== ''));
  }, [rawRows, headerRowIndex]);

  const lintResult = useMemo(() => {
    if (!rawRows || dataRows.length === 0) return null;
    if (!mapping.invoiceNumber || !mapping.invoiceDate || !mapping.taxableValue || !mapping.invoiceValue) {
      return null;
    }

    const colIdx = (key: string) => {
      const header = mapping[key];
      return header ? headers.indexOf(header) : -1;
    };

    const get = (cells: string[], key: string) => {
      const idx = colIdx(key);
      return idx >= 0 ? (cells[idx] ?? '').trim() : '';
    };

    const records: SalesInvoiceRecord[] = dataRows.map(({ cells, sourceRowNumber }, rowIndex) => {
      const recipientGstin = get(cells, 'recipientGstin') || null;
      const taxable = parseRupeesToPaisa(get(cells, 'taxableValue')).paisa ?? 0;
      const igst = parseRupeesToPaisa(get(cells, 'igst')).paisa ?? 0;
      const cgst = parseRupeesToPaisa(get(cells, 'cgst')).paisa ?? 0;
      const sgst = parseRupeesToPaisa(get(cells, 'sgst')).paisa ?? 0;
      const cess = parseRupeesToPaisa(get(cells, 'cess')).paisa ?? 0;
      const tcsAmount = parseRupeesToPaisa(get(cells, 'tcs')).paisa ?? 0;
      const invoiceValue = parseRupeesToPaisa(get(cells, 'invoiceValue')).paisa ?? 0;
      const rateRaw = get(cells, 'rate').replace('%', '').trim();
      const rateNum = rateRaw ? Number(rateRaw) : NaN;
      const rateBps = Number.isFinite(rateNum) ? Math.round(rateNum * 100) : null;
      const rcmRaw = get(cells, 'reverseCharge').toUpperCase();
      const reverseCharge =
        rcmRaw === 'Y' || rcmRaw === 'YES' || rcmRaw === 'TRUE'
          ? true
          : rcmRaw === 'N' || rcmRaw === 'NO' || rcmRaw === 'FALSE'
            ? false
            : null;
      const irnRaw = get(cells, 'irn');

      return {
        rowIndex,
        sourceRowNumber,
        invoiceNumber: get(cells, 'invoiceNumber'),
        invoiceDate: parseIndianDate(get(cells, 'invoiceDate')),
        docType: parseDocType(get(cells, 'docType'), get(cells, 'supplyType'), get(cells, 'invoiceNumber')),
        supplyType: parseSupplyType(get(cells, 'supplyType'), Boolean(recipientGstin)),
        supplierGstin: null,
        supplierStateCode: supplierState,
        recipientGstin,
        recipientName: get(cells, 'recipientName') || null,
        recipientAddress: get(cells, 'recipientAddress') || null,
        placeOfSupplyStateCode: resolveStateCode(get(cells, 'placeOfSupply')),
        reverseCharge,
        hsnOrSac: get(cells, 'hsnOrSac') || null,
        description: get(cells, 'description') || null,
        quantity: get(cells, 'quantity') ? Number(get(cells, 'quantity')) : null,
        uqc: get(cells, 'uqc') || null,
        rateBps,
        amounts: {
          taxableValue: taxable,
          igst,
          cgst,
          sgst,
          cess,
          totalTax: igst + cgst + sgst + cess,
          invoiceValue,
        },
        tcsAmount,
        irnPresent: colIdx('irn') >= 0 ? irnRaw.length > 0 : null,
      };
    });

    return lintSalesRegister(records, {
      supplierStateCode: supplierState,
      turnoverTier,
      financialYearStartYear: fyStartYear,
      lineItemMode,
      ecommerceTcsMode,
    });
  }, [rawRows, dataRows, headers, mapping, supplierState, turnoverTier, fyStartYear, lineItemMode, ecommerceTcsMode]);

  const filteredFindings = useMemo(() => {
    if (!lintResult) return [];
    if (severityFilter === 'all') return lintResult.findings;
    return lintResult.findings.filter((f) => f.severity === severityFilter);
  }, [lintResult, severityFilter]);

  const exportHeaders = ['Rule ID', 'Severity', 'Source Row', 'Field', 'Message', 'Suggested Fix', 'Citation'];
  const exportRows = () =>
    (lintResult?.findings ?? []).map((f) => [
      f.ruleId,
      f.severity.toUpperCase(),
      f.sourceRowNumber ?? 'Series',
      f.field ?? '',
      f.message,
      f.suggestion ?? '',
      f.citation ?? '',
    ]);

  const requiredMissing = SALES_COLUMN_SPECS.filter((s) => s.required && !mapping[s.key]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-rule bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1 text-xs">
          <span className="font-medium text-ink-secondary">Your State (Supplier)</span>
          <select
            value={supplierState}
            onChange={(e) => setSupplierState(e.target.value)}
            className="w-full rounded-lg border border-rule bg-paper px-2.5 py-2 text-xs text-ink outline-none focus:border-brass"
          >
            {states.map((s) => (
              <option key={s.code} value={s.code}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs">
          <span className="font-medium text-ink-secondary">Preceding FY Turnover</span>
          <select
            value={turnoverTier}
            onChange={(e) => setTurnoverTier(e.target.value as TurnoverTier)}
            className="w-full rounded-lg border border-rule bg-paper px-2.5 py-2 text-xs text-ink outline-none focus:border-brass"
          >
            <option value="UP_TO_5CR">Up to ₹5 Crore (4-digit B2B HSN)</option>
            <option value="ABOVE_5CR">Above ₹5 Crore (6-digit HSN + IRN)</option>
          </select>
        </label>

        <label className="space-y-1 text-xs">
          <span className="font-medium text-ink-secondary">Financial Year</span>
          <select
            value={fyStartYear}
            onChange={(e) => setFyStartYear(Number(e.target.value))}
            className="w-full rounded-lg border border-rule bg-paper px-2.5 py-2 text-xs text-ink outline-none focus:border-brass"
          >
            <option value={2026}>FY 2026–27 (Sec 74A)</option>
            <option value={2025}>FY 2025–26 (Sec 74A)</option>
            <option value={2024}>FY 2024–25 (Sec 74A)</option>
            <option value={2023}>FY 2023–24 (Sec 73/74)</option>
          </select>
        </label>

        <div className="flex flex-col justify-end gap-1.5 pb-1 text-xs text-ink">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={lineItemMode}
              onChange={(e) => setLineItemMode(e.target.checked)}
              className="h-4 w-4 accent-ink"
            />
            <span>Multiple line items per invoice</span>
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={ecommerceTcsMode}
              onChange={(e) => setEcommerceTcsMode(e.target.checked)}
              className="h-4 w-4 accent-ink"
            />
            <span>Check GST Sec 52 TCS (0.5%)</span>
          </label>
        </div>
      </div>

      <FileDropzone
        accept=".csv,.xlsx,.xls"
        hint="Drop a Tally, Zoho, or Excel sales register (.xlsx, .xls, .csv — max 25 MB). Header rows are auto-detected."
        busy={busy}
        onFile={handleFile}
        onSample={() => loadMatrix(SAMPLE_ROWS, 'sample-sales-register.xlsx')}
        sampleLabel="Try with sample register (contains 6 seeded findings)"
      />

      {error && (
        <div className="rounded-lg border border-vermilion/30 bg-vermilion/5 px-3.5 py-2.5 text-xs text-vermilion">
          {error}
        </div>
      )}

      {rawRows && (
        <section className="space-y-4 rounded-xl border border-rule bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink">
                Step 2 · Confirm column mapping ({fileName})
              </h2>
              <p className="text-xs text-ink-secondary">
                Detected header on row <span className="font-mono-data">{headerRowIndex + 1}</span> ·{' '}
                <span className="font-mono-data">{dataRows.length}</span> data rows. Ambiguous dates
                default to Indian DD/MM/YYYY.
              </p>
            </div>
            <label className="flex items-center gap-1.5 text-xs text-ink-secondary">
              Header row:
              <input
                type="number"
                min={1}
                max={Math.max(1, rawRows.length)}
                value={headerRowIndex + 1}
                onChange={(e) => {
                  const idx = Math.max(0, Math.min(rawRows.length - 1, Number(e.target.value) - 1));
                  setHeaderRowIndex(idx);
                  const nextHeaders = (rawRows[idx] ?? []).map((h, i) => h.trim() || `Column ${i + 1}`);
                  setMapping(autoMapColumns(nextHeaders, SALES_COLUMN_SPECS));
                }}
                className="w-16 rounded border border-rule bg-paper px-2 py-1 font-mono-data text-xs text-ink"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {SALES_COLUMN_SPECS.map((spec) => (
              <label key={spec.key} className="space-y-1 text-[11px]">
                <span className="font-medium text-ink-secondary">
                  {spec.label}
                  {spec.required && <span className="ml-0.5 text-vermilion">*</span>}
                </span>
                <select
                  value={mapping[spec.key] ?? ''}
                  onChange={(e) =>
                    setMapping((prev) => ({ ...prev, [spec.key]: e.target.value }))
                  }
                  className="w-full rounded border border-rule bg-paper px-2 py-1.5 text-xs text-ink outline-none focus:border-brass"
                >
                  <option value="">— Not mapped —</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>

          {requiredMissing.length > 0 && (
            <div className="rounded-lg border border-warn/40 bg-warn/5 px-3 py-2 text-xs text-warn">
              Map required columns to run checks:{' '}
              {requiredMissing.map((s) => s.label).join(', ')}.
            </div>
          )}
        </section>
      )}

      {lintResult && (
        <section className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            <div className="rounded-xl border border-rule bg-surface p-3">
              <div className="text-[11px] text-ink-secondary">Rows / Invoices</div>
              <div className="mt-1 font-mono-data text-lg font-semibold">
                {lintResult.summary.totalRows} / {lintResult.summary.uniqueInvoices}
              </div>
            </div>
            <div className="rounded-xl border border-rule bg-surface p-3">
              <div className="text-[11px] text-vermilion">Errors</div>
              <div className="mt-1 font-mono-data text-lg font-semibold text-vermilion">
                {lintResult.summary.errorCount}
              </div>
            </div>
            <div className="rounded-xl border border-rule bg-surface p-3">
              <div className="text-[11px] text-warn">Warnings</div>
              <div className="mt-1 font-mono-data text-lg font-semibold text-warn">
                {lintResult.summary.warningCount}
              </div>
            </div>
            <div className="rounded-xl border border-rule bg-surface p-3">
              <div className="text-[11px] text-ink-secondary">Taxable Total</div>
              <div className="mt-1 font-mono-data text-sm font-semibold">
                {formatInr(lintResult.summary.totalTaxablePaisa)}
              </div>
            </div>
            <div className="rounded-xl border border-rule bg-surface p-3">
              <div className="text-[11px] text-ink-secondary">Total GST</div>
              <div className="mt-1 font-mono-data text-sm font-semibold">
                {formatInr(
                  lintResult.summary.totalIgstPaisa +
                    lintResult.summary.totalCgstPaisa +
                    lintResult.summary.totalSgstPaisa +
                    lintResult.summary.totalCessPaisa,
                )}
              </div>
            </div>
            <div className="rounded-xl border border-rule bg-surface p-3">
              <div className="text-[11px] text-ink-secondary">Invoice Value</div>
              <div className="mt-1 font-mono-data text-sm font-semibold">
                {formatInr(lintResult.summary.totalInvoiceValuePaisa)}
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-info/30 bg-info/5 px-3.5 py-2.5 text-xs leading-relaxed text-ink-secondary">
            <strong className="text-info">Statutory context:</strong> {lintResult.penaltyStatuteNote}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', `All (${lintResult.findings.length})`],
                  ['error', `Errors (${lintResult.summary.errorCount})`],
                  ['warning', `Warnings (${lintResult.summary.warningCount})`],
                  ['info', `Info (${lintResult.summary.infoCount})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSeverityFilter(key)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    severityFilter === key
                      ? 'bg-ink text-paper'
                      : 'border border-rule bg-surface text-ink-secondary hover:border-brass'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => exportSafeCsv('takhti-sales-lint.csv', exportHeaders, exportRows())}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-brass"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  void exportSafeXlsx('takhti-sales-lint.xlsx', 'Findings', exportHeaders, exportRows())
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-paper hover:opacity-90"
              >
                <Download className="h-3.5 w-3.5" />
                Export XLSX
              </button>
            </div>
          </div>

          {filteredFindings.length === 0 ? (
            <div className="flex items-center justify-center gap-2 rounded-xl border border-ok/30 bg-ok/5 p-8 text-sm font-medium text-ok">
              <CheckCircle2 className="h-5 w-5" />
              No findings in this view.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-rule bg-surface">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                <thead className="border-b border-rule bg-sunk/70 text-[11px] uppercase tracking-wider text-ink-secondary">
                  <tr>
                    <th className="px-3 py-2.5">Rule</th>
                    <th className="px-3 py-2.5">Severity</th>
                    <th className="px-3 py-2.5">Row</th>
                    <th className="px-3 py-2.5">Finding &amp; Suggested Fix</th>
                    <th className="px-3 py-2.5">Citation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule/70">
                  {filteredFindings.map((f, idx) => (
                    <tr key={`${f.ruleId}-${f.rowIndex}-${idx}`} className="align-top hover:bg-paper/70">
                      <td className="px-3 py-2.5 font-mono-data text-[11px] font-medium text-ink">
                        {f.ruleId}
                      </td>
                      <td className="px-3 py-2.5">
                        {f.severity === 'error' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-vermilion/10 px-2 py-0.5 text-[11px] font-medium text-vermilion">
                            <XCircle className="h-3 w-3" /> Error
                          </span>
                        ) : f.severity === 'warning' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-warn/10 px-2 py-0.5 text-[11px] font-medium text-warn">
                            <AlertTriangle className="h-3 w-3" /> Warning
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-info/10 px-2 py-0.5 text-[11px] font-medium text-info">
                            <Info className="h-3 w-3" /> Info
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono-data text-ink-muted">
                        {f.sourceRowNumber ?? 'Series'}
                      </td>
                      <td className="max-w-md px-3 py-2.5">
                        <div className="font-medium text-ink">{f.message}</div>
                        {f.suggestion && (
                          <div className="mt-1 text-[11px] leading-snug text-ink-secondary">
                            {f.suggestion}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-[11px] text-ink-muted">{f.citation ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
