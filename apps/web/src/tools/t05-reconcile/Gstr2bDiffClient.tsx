'use client';

import { useMemo, useState } from 'react';
import { Download, AlertTriangle, CheckCircle2, XCircle, Sparkles } from 'lucide-react';
import {
  PURCHASE_COLUMN_SPECS,
  autoMapColumns,
  buildPendingSnapshot,
  computeGstinChecksum,
  detectHeaderRow,
  evaluatePendingRollover,
  formatInr,
  normalizeInvoiceNumber,
  parseGstr2bJson,
  parseIndianDate,
  parsePendingSnapshotJson,
  parseRupeesToPaisa,
  reconcileInwardDocs,
  type CanonicalInwardDoc,
  type DocType,
  type ImsAction,
  type ReconcileBucket,
  type TakhtiImsPendingSnapshot,
} from '@takhti/core';
import { FileDropzone } from '@/components/FileDropzone';
import { downloadTextFile, exportSafeCsv, exportSafeXlsx, parseSpreadsheetFile } from '@/lib/spreadsheet';

function mk(prefix14: string): string {
  return `${prefix14}${computeGstinChecksum(prefix14)}`;
}

const SUP_A = mk('27AABCK1111B1Z');
const SUP_B = mk('29AACCD2222C1Z');

const SAMPLE_BOOKS_ROWS: string[][] = [
  ['Supplier GSTIN', 'Supplier Name', 'Doc Type', 'Invoice No', 'Invoice Date', 'Taxable Value', 'IGST', 'CGST', 'SGST', 'Invoice Value'],
  [SUP_A, 'Kaveri Plastics', 'INV', 'INV/26-27/0001', '05-05-2026', '50,000.00', '0', '4,500.00', '4,500.00', '59,000.00'],
  [SUP_A, 'Kaveri Plastics', 'INV', 'INV/26-27/0042', '10-05-2026', '25,000.00', '0', '2,250.00', '2,250.00', '29,500.00'],
  [SUP_B, 'Deccan Systems', 'INV', 'DS-2026-09', '12-05-2026', '40,000.00', '0', '3,600.00', '3,600.00', '47,200.00'],
  [SUP_A, 'Kaveri Plastics', 'INV', 'KP-900', '18-05-2026', '10,000.00', '0', '900.00', '900.00', '11,800.00'],
  [SUP_B, 'Deccan Systems', 'INV', 'DS-ONLY-BOOKS', '20-05-2026', '15,000.00', '2,700.00', '0', '0', '17,700.00'],
];

const SAMPLE_PORTAL_JSON = {
  gstin: '27AAPFU0939F1ZV',
  rtnprd: '052026',
  gendt: '14-06-2026',
  data: {
    docdata: {
      b2b: [
        {
          ctin: SUP_A,
          trdnm: 'Kaveri Plastics',
          supfildt: '10-06-2026',
          supprd: '052026',
          inv: [
            { inum: 'INV/26-27/0001', idt: '05-05-2026', txval: 50000, igst: 0, cgst: 4500, sgst: 4500, val: 59000, itcavl: 'Y' },
            { inum: 'INV-42', idt: '10-05-2026', txval: 25000, igst: 0, cgst: 2250, sgst: 2250, val: 29500, itcavl: 'Y' },
            { inum: 'KP-900', idt: '18-05-2026', txval: 11000, igst: 0, cgst: 990, sgst: 990, val: 12980, itcavl: 'Y' },
            { inum: 'KP-MISSED-BOOK', idt: '22-05-2026', txval: 8000, igst: 0, cgst: 720, sgst: 720, val: 9440, itcavl: 'Y' },
          ],
        },
        {
          ctin: SUP_B,
          trdnm: 'Deccan Systems',
          supfildt: '11-06-2026',
          supprd: '052026',
          inv: [
            { inum: 'DS-2026-09', idt: '12-05-2026', txval: 40000, igst: 7200, cgst: 0, sgst: 0, val: 47200, itcavl: 'Y' },
          ],
        },
      ],
    },
  },
};

function matrixToInwardDocs(rows: string[][], source: 'BOOKS' | 'IMS'): CanonicalInwardDoc[] {
  const detected = detectHeaderRow(rows);
  const map = autoMapColumns(detected.headers, PURCHASE_COLUMN_SPECS);
  const missingReq = ['supplierGstin', 'docNumber', 'taxableValue'].filter((k) => !map[k]);
  if (missingReq.length > 0) {
    throw new Error(
      `Could not auto-detect required column(s): ${missingReq.join(', ')}. Detected headers: ${detected.headers.slice(0, 8).join(', ')}.`,
    );
  }
  const idx = (key: string) => (map[key] ? detected.headers.indexOf(map[key]!) : -1);
  const get = (cells: string[], key: string) => {
    const i = idx(key);
    return i >= 0 ? (cells[i] ?? '').trim() : '';
  };

  return detected.dataRows.map((cells, offset) => {
    const docNum = get(cells, 'docNumber');
    const docTypeRaw = get(cells, 'docType').toUpperCase();
    const docType: DocType = docTypeRaw.includes('CR') ? 'CRN' : docTypeRaw.includes('DR') ? 'DRN' : 'INV';
    const tx = parseRupeesToPaisa(get(cells, 'taxableValue')).paisa ?? 0;
    const igst = parseRupeesToPaisa(get(cells, 'igst')).paisa ?? 0;
    const cgst = parseRupeesToPaisa(get(cells, 'cgst')).paisa ?? 0;
    const sgst = parseRupeesToPaisa(get(cells, 'sgst')).paisa ?? 0;
    const cess = parseRupeesToPaisa(get(cells, 'cess')).paisa ?? 0;
    const totalTax = igst + cgst + sgst + cess;
    const valRaw = parseRupeesToPaisa(get(cells, 'invoiceValue')).paisa;
    const imsRaw = get(cells, 'imsStatus').toUpperCase();
    const currentImsAction: ImsAction =
      imsRaw.startsWith('A') ? 'A' : imsRaw.startsWith('R') ? 'R' : imsRaw.startsWith('P') ? 'P' : 'NONE';

    return {
      id: `${source}-${offset + 1}`,
      source,
      sourceRowNumber: detected.headerRowIndex + 2 + offset,
      supplierGstin: get(cells, 'supplierGstin').toUpperCase(),
      supplierName: get(cells, 'supplierName') || null,
      docType,
      docNumber: docNum,
      normalizedDocNumber: normalizeInvoiceNumber(docNum).normalized,
      docDate: parseIndianDate(get(cells, 'docDate')),
      reverseCharge: ['Y', 'YES', 'TRUE'].includes(get(cells, 'reverseCharge').toUpperCase()),
      itcAvailable: get(cells, 'itcAvailable').toUpperCase() === 'N' ? 'N' : 'Y',
      amounts: { taxableValue: tx, igst, cgst, sgst, cess, totalTax, invoiceValue: valRaw ?? tx + totalTax },
      currentImsAction,
    };
  });
}

const BUCKET_META: Record<ReconcileBucket, { label: string; tone: string }> = {
  MATCHED: { label: 'Matched', tone: 'bg-ok/10 text-ok' },
  MATCHED_TOLERANCE: { label: 'Matched (Norm/Tol)', tone: 'bg-ok/10 text-ok' },
  VALUE_MISMATCH: { label: 'Value Mismatch', tone: 'bg-vermilion/10 text-vermilion' },
  TAX_HEAD_MISMATCH: { label: 'Tax Head', tone: 'bg-vermilion/10 text-vermilion' },
  MISSING_IN_BOOKS: { label: 'Missing in Books', tone: 'bg-warn/10 text-warn' },
  MISSING_IN_PORTAL: { label: 'Missing in Portal', tone: 'bg-warn/10 text-warn' },
  AMBIGUOUS_OR_DUPLICATE: { label: 'Duplicate', tone: 'bg-info/10 text-info' },
};

export function Gstr2bDiffClient() {
  const [booksDocs, setBooksDocs] = useState<CanonicalInwardDoc[] | null>(null);
  const [booksLabel, setBooksLabel] = useState('');
  const [portalDocs, setPortalDocs] = useState<CanonicalInwardDoc[] | null>(null);
  const [portalLabel, setPortalLabel] = useState('');
  const [recipientGstin, setRecipientGstin] = useState<string | null>(null);
  const [snapshotPeriod, setSnapshotPeriod] = useState('2026-12');
  const [priorSnapshot, setPriorSnapshot] = useState<TakhtiImsPendingSnapshot | null>(null);
  const [toleranceRs, setToleranceRs] = useState(1);
  const [dateWindow, setDateWindow] = useState(3);
  const [bucketFilter, setBucketFilter] = useState<'ALL' | 'ACTION' | ReconcileBucket>('ALL');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadSample = () => {
    setError(null);
    setBooksDocs(matrixToInwardDocs(SAMPLE_BOOKS_ROWS, 'BOOKS'));
    setBooksLabel('sample-purchase-register.xlsx');
    const p = parseGstr2bJson(SAMPLE_PORTAL_JSON);
    setPortalDocs(p.docs);
    setRecipientGstin(p.recipientGstin);
    setPortalLabel('sample-gstr2b-052026.json');
  };

  const handleBooks = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const parsed = await parseSpreadsheetFile(file);
      setBooksDocs(matrixToInwardDocs(parsed.rows, 'BOOKS'));
      setBooksLabel(file.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to parse purchase register.');
    } finally {
      setBusy(false);
    }
  };

  const handlePortal = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      if (file.name.toLowerCase().endsWith('.json')) {
        const raw = JSON.parse(await file.text()) as unknown;
        const parsed = parseGstr2bJson(raw);
        setPortalDocs(parsed.docs);
        setRecipientGstin(parsed.recipientGstin);
        setPortalLabel(file.name);
      } else {
        const parsed = await parseSpreadsheetFile(file);
        setPortalDocs(matrixToInwardDocs(parsed.rows, 'IMS'));
        setPortalLabel(file.name);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to parse GSTR-2B / IMS file.');
    } finally {
      setBusy(false);
    }
  };

  const result = useMemo(() => {
    if (!booksDocs || !portalDocs) return null;
    return reconcileInwardDocs(booksDocs, portalDocs, {
      amountTolerancePaisa: toleranceRs * 100,
      dateToleranceDays: dateWindow,
      ignoreLeadingZeros: true,
      stripFinancialYearPrefix: true,
    });
  }, [booksDocs, portalDocs, toleranceRs, dateWindow]);

  const rollover = useMemo(() => {
    if (!priorSnapshot || !portalDocs) return null;
    return evaluatePendingRollover(priorSnapshot, portalDocs, recipientGstin, snapshotPeriod);
  }, [priorSnapshot, portalDocs, recipientGstin, snapshotPeriod]);

  const handleImportSnapshot = async (file: File) => {
    setError(null);
    try {
      const snap = parsePendingSnapshotJson(JSON.parse(await file.text()) as unknown);
      setPriorSnapshot(snap);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid pending snapshot JSON.');
    }
  };

  const handleExportSnapshot = () => {
    if (!result) return;
    const snap = buildPendingSnapshot({
      recipientGstin,
      snapshotPeriod,
      exportedAt: new Date().toISOString().slice(0, 10),
      pairs: result.pairs,
      priorSnapshot,
    });
    downloadTextFile(
      JSON.stringify(snap, null, 2),
      `takhti-ims-pending-${snapshotPeriod}.json`,
      'application/json;charset=utf-8;',
    );
  };

  const visiblePairs = useMemo(() => {
    if (!result) return [];
    if (bucketFilter === 'ALL') return result.pairs;
    if (bucketFilter === 'ACTION') {
      return result.pairs.filter((p) => p.bucket !== 'MATCHED' && p.bucket !== 'MATCHED_TOLERANCE');
    }
    return result.pairs.filter((p) => p.bucket === bucketFilter);
  }, [result, bucketFilter]);

  const exportHeaders = [
    'Bucket',
    'Match Pass',
    'Supplier GSTIN',
    'Supplier Name',
    'Doc Type',
    'Books Inv #',
    'Portal Inv #',
    'Books Value (₹)',
    'Portal Value (₹)',
    'Tax Delta (₹)',
    'Suggested IMS Action',
    'Notes / Rule IDs',
  ];

  const exportRows = () =>
    (result?.pairs ?? []).map((p) => {
      const ref = p.portalDoc ?? p.booksDoc;
      return [
        BUCKET_META[p.bucket].label,
        p.matchPass,
        ref?.supplierGstin ?? '',
        ref?.supplierName ?? '',
        ref?.docType ?? '',
        p.booksDoc?.docNumber ?? '',
        p.portalDoc?.docNumber ?? '',
        p.booksDoc ? (p.booksDoc.amounts.invoiceValue / 100).toFixed(2) : '',
        p.portalDoc ? (p.portalDoc.amounts.invoiceValue / 100).toFixed(2) : '',
        p.deltas ? (p.deltas.totalTax / 100).toFixed(2) : '',
        p.suggestedImsAction ?? '',
        [...p.findings.map((f) => `[${f.ruleId}] ${f.message}`), ...p.imsNotes].join(' | '),
      ];
    });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-ink-secondary">
            <span>1. Purchase Register (Books)</span>
            {booksLabel && <span className="font-mono-data text-[11px] text-ok">{booksLabel} ({booksDocs?.length})</span>}
          </div>
          <FileDropzone
            accept=".csv,.xlsx,.xls"
            hint="Tally, Zoho, or Excel purchase register (.xlsx, .xls, .csv)"
            busy={busy}
            onFile={handleBooks}
            onSample={loadSample}
            sampleLabel="Load sample Books + GSTR-2B"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-ink-secondary">
            <span>2. GSTR-2B JSON or IMS Sheet</span>
            {portalLabel && <span className="font-mono-data text-[11px] text-ok">{portalLabel} ({portalDocs?.length})</span>}
          </div>
          <FileDropzone
            accept=".json,.csv,.xlsx,.xls"
            hint="Official GST Portal GSTR-2B .json or IMS offline .xlsx/.csv"
            busy={busy}
            onFile={handlePortal}
            onSample={loadSample}
            sampleLabel="Load sample pair"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-vermilion/30 bg-vermilion/5 px-3.5 py-2.5 text-xs text-vermilion">
          {error}
        </div>
      )}

      {!result && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={loadSample}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-surface px-4 py-2 text-xs font-medium text-ink hover:border-brass"
          >
            <Sparkles className="h-3.5 w-3.5 text-brass" />
            Run demo reconciliation (Books ↔ GSTR-2B JSON)
          </button>
        </div>
      )}

      {result && (
        <section className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            <div className="rounded-xl border border-rule bg-surface p-3">
              <div className="text-[11px] text-ok">Matched</div>
              <div className="mt-1 font-mono-data text-lg font-semibold text-ok">
                {result.summary.bucketCounts.MATCHED + result.summary.bucketCounts.MATCHED_TOLERANCE}
              </div>
            </div>
            <div className="rounded-xl border border-rule bg-surface p-3">
              <div className="text-[11px] text-vermilion">Value Δ</div>
              <div className="mt-1 font-mono-data text-lg font-semibold text-vermilion">
                {result.summary.bucketCounts.VALUE_MISMATCH}
              </div>
            </div>
            <div className="rounded-xl border border-rule bg-surface p-3">
              <div className="text-[11px] text-vermilion">Tax Head</div>
              <div className="mt-1 font-mono-data text-lg font-semibold text-vermilion">
                {result.summary.bucketCounts.TAX_HEAD_MISMATCH}
              </div>
            </div>
            <div className="rounded-xl border border-rule bg-surface p-3">
              <div className="text-[11px] text-warn">Missing Books</div>
              <div className="mt-1 font-mono-data text-lg font-semibold text-warn">
                {result.summary.bucketCounts.MISSING_IN_BOOKS}
              </div>
            </div>
            <div className="rounded-xl border border-rule bg-surface p-3">
              <div className="text-[11px] text-warn">Missing Portal</div>
              <div className="mt-1 font-mono-data text-lg font-semibold text-warn">
                {result.summary.bucketCounts.MISSING_IN_PORTAL}
              </div>
            </div>
            <div className="rounded-xl border border-rule bg-surface p-3">
              <div className="text-[11px] text-info">Duplicates</div>
              <div className="mt-1 font-mono-data text-lg font-semibold text-info">
                {result.summary.bucketCounts.AMBIGUOUS_OR_DUPLICATE}
              </div>
            </div>
            <div className="rounded-xl border border-rule bg-surface p-3">
              <div className="text-[11px] text-ink-secondary">Net Tax Δ</div>
              <div className="mt-1 font-mono-data text-sm font-semibold">
                {formatInr(result.summary.taxDeltaPaisa)}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rule bg-surface p-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 text-ink-secondary">
                Tolerance:
                <select
                  value={toleranceRs}
                  onChange={(e) => setToleranceRs(Number(e.target.value))}
                  className="rounded border border-rule bg-paper px-2 py-1 font-mono-data text-xs text-ink"
                >
                  <option value={0}>₹0</option>
                  <option value={1}>₹1</option>
                  <option value={5}>₹5</option>
                  <option value={10}>₹10</option>
                </select>
              </label>
              <label className="flex items-center gap-1.5 text-ink-secondary">
                Date window:
                <select
                  value={dateWindow}
                  onChange={(e) => setDateWindow(Number(e.target.value))}
                  className="rounded border border-rule bg-paper px-2 py-1 font-mono-data text-xs text-ink"
                >
                  <option value={0}>Exact</option>
                  <option value={3}>±3d</option>
                  <option value={7}>±7d</option>
                </select>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-ink-secondary">
                Period:
                <input
                  type="month"
                  value={snapshotPeriod}
                  onChange={(e) => setSnapshotPeriod(e.target.value)}
                  className="rounded border border-rule bg-paper px-2 py-1 font-mono-data text-xs text-ink"
                />
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rule bg-paper px-3 py-1.5 text-xs font-medium text-ink hover:border-brass">
                Import Prior Pending JSON
                <input
                  type="file"
                  accept=".json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleImportSnapshot(f);
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                type="button"
                onClick={handleExportSnapshot}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-paper px-3 py-1.5 text-xs font-medium text-ink hover:border-brass"
              >
                <Download className="h-3.5 w-3.5" />
                Pending JSON
              </button>
              <button
                type="button"
                onClick={() => exportSafeCsv('takhti-ims-action-sheet.csv', exportHeaders, exportRows())}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-paper px-3 py-1.5 text-xs font-medium text-ink hover:border-brass"
              >
                <Download className="h-3.5 w-3.5" />
                Action Sheet CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  void exportSafeXlsx('takhti-ims-action-sheet.xlsx', 'IMS Action Sheet', exportHeaders, exportRows())
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-paper hover:opacity-90"
              >
                <Download className="h-3.5 w-3.5" />
                Export XLSX
              </button>
            </div>
          </div>

          {rollover && (
            <div
              className={`space-y-1.5 rounded-xl border p-3.5 text-xs ${
                rollover.crossClientMismatch || rollover.overdueCreditNotes.length > 0
                  ? 'border-vermilion/40 bg-vermilion/5'
                  : 'border-info/30 bg-info/5'
              }`}
            >
              <div className="font-semibold text-ink">
                Prior-Month Pending Rollover ({priorSnapshot?.snapshotPeriod} → {snapshotPeriod})
              </div>
              {rollover.findings.length === 0 ? (
                <div className="text-ink-secondary">No rollover alerts for this period.</div>
              ) : (
                <ul className="space-y-1 text-ink-secondary">
                  {rollover.findings.map((f, idx) => (
                    <li key={`${f.ruleId}-${idx}`}>
                      <span className="mr-1 rounded bg-sunk px-1 py-0.5 font-mono-data text-[10px]">
                        {f.ruleId}
                      </span>
                      {f.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['ALL', 'All'],
                ['ACTION', 'Action Needed'],
                ['VALUE_MISMATCH', 'Value Mismatch'],
                ['TAX_HEAD_MISMATCH', 'Tax Head'],
                ['MISSING_IN_BOOKS', 'Deemed Accept Risk'],
                ['MISSING_IN_PORTAL', 'Missing in Portal'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setBucketFilter(k)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  bucketFilter === k
                    ? 'bg-ink text-paper'
                    : 'border border-rule bg-surface text-ink-secondary hover:border-brass'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto rounded-xl border border-rule bg-surface">
            <table className="w-full min-w-[900px] border-collapse text-left text-xs">
              <thead className="border-b border-rule bg-sunk/70 text-[11px] uppercase tracking-wider text-ink-secondary">
                <tr>
                  <th className="px-3 py-2.5">Bucket</th>
                  <th className="px-3 py-2.5">Supplier</th>
                  <th className="px-3 py-2.5">Books Inv #</th>
                  <th className="px-3 py-2.5">Portal Inv #</th>
                  <th className="px-3 py-2.5 text-right">Books ₹</th>
                  <th className="px-3 py-2.5 text-right">Portal ₹</th>
                  <th className="px-3 py-2.5">IMS Draft</th>
                  <th className="px-3 py-2.5">Findings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule/70">
                {visiblePairs.map((p, i) => {
                  const ref = p.portalDoc ?? p.booksDoc;
                  const meta = BUCKET_META[p.bucket];
                  return (
                    <tr key={`${ref?.id ?? i}-${i}`} className="align-top hover:bg-paper/70">
                      <td className="px-3 py-2.5">
                        <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${meta.tone}`}>
                          {p.bucket.startsWith('MATCHED') ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : p.bucket === 'VALUE_MISMATCH' || p.bucket === 'TAX_HEAD_MISMATCH' ? (
                            <XCircle className="h-3 w-3" />
                          ) : (
                            <AlertTriangle className="h-3 w-3" />
                          )}
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-medium text-ink">{ref?.supplierName ?? '—'}</div>
                        <div className="font-mono-data text-[10px] text-ink-muted">{ref?.supplierGstin}</div>
                      </td>
                      <td className="px-3 py-2.5 font-mono-data text-ink">{p.booksDoc?.docNumber ?? '—'}</td>
                      <td className="px-3 py-2.5 font-mono-data text-ink">{p.portalDoc?.docNumber ?? '—'}</td>
                      <td className="px-3 py-2.5 text-right font-mono-data">
                        {p.booksDoc ? formatInr(p.booksDoc.amounts.invoiceValue) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-data">
                        {p.portalDoc ? formatInr(p.portalDoc.amounts.invoiceValue) : '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        {p.suggestedImsAction && p.suggestedImsAction !== 'NONE' ? (
                          <span className="whitespace-nowrap rounded bg-sunk px-2 py-0.5 font-mono-data text-[11px] font-semibold">
                            {p.suggestedImsAction === 'A'
                              ? 'Accept (A)'
                              : p.suggestedImsAction === 'P'
                                ? 'Pending (P)'
                                : 'Reject (R)'}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="max-w-xs px-3 py-2.5 text-[11px] text-ink-secondary">
                        {p.findings.length === 0 && p.imsNotes.length === 0 ? (
                          <span className="text-ink-muted">Exact match.</span>
                        ) : (
                          <ul className="space-y-1">
                            {p.findings.map((f, j) => (
                              <li key={`${f.ruleId}-${j}`}>
                                <span className="mr-1 rounded bg-sunk px-1 py-0.5 font-mono-data text-[10px]">
                                  {f.ruleId}
                                </span>
                                {f.message}
                              </li>
                            ))}
                            {p.imsNotes.map((n, j) => (
                              <li key={`n-${j}`} className="text-ink-muted">
                                {n}
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
