'use client';

import { useMemo, useState } from 'react';
import { Download, AlertTriangle, CheckCircle2, XCircle, Sparkles } from 'lucide-react';
import {
  PAID_INVOICE_COLUMN_SPECS,
  auditPaidInvoicesAgainstBank,
  autoMapColumns,
  detectHeaderRow,
  formatInr,
  parseBankStatementRows,
  parseIndianDate,
  parseRupeesToPaisa,
  type BankTxn,
  type PaidInvoiceRecord,
  type PaymentAuditBucket,
} from '@takhti/core';
import { FileDropzone } from '@/components/FileDropzone';
import { exportSafeCsv, exportSafeXlsx, parseSpreadsheetFile } from '@/lib/spreadsheet';

const SAMPLE_PAID_INVOICES: string[][] = [
  ['Invoice No', 'Customer Name', 'Invoice Date', 'Paid Date', 'Ref No', 'Taxable Value', 'Invoice Value'],
  ['INV-201', 'Alpha Retail', '01-03-2026', '05-03-2026', 'UTR26030511223344', '50,000.00', '59,000.00'],
  ['INV-202', 'Beta Consulting', '03-03-2026', '10-03-2026', '', '1,00,000.00', '1,18,000.00'],
  ['INV-203', 'Gamma Traders', '04-03-2026', '11-03-2026', '407112345678', '25,000.00', '29,500.00'],
  ['INV-204', 'Delta Corp (Zoho Ghost)', '06-03-2026', '15-03-2026', '', '3,22,033.90', '3,80,000.00'],
];

const SAMPLE_HDFC_BANK: string[][] = [
  ['HDFC Bank Statement — March 2026 (Anonymized Sample)'],
  [],
  ['Date', 'Narration', 'Chq/Ref No.', 'Value Dt', 'Withdrawal Amt', 'Deposit Amt', 'Closing Balance'],
  ['05/03/26', 'NEFT CR-SBIN0001234-ALPHA RETAIL-UTR26030511223344', 'UTR26030511223344', '05/03/26', '', '59,000.00', '1,59,000.00'],
  ['10/03/26', 'NEFT CR-ICIC0004321-BETA CONSULTING-ICIN260310998877', 'ICIN260310998877', '10/03/26', '', '1,08,000.00', '2,67,000.00'],
  ['11/03/26', 'UPI/P2A/407112345678/GAMMA TRADERS/OKAXIS', '407112345678', '11/03/26', '', '29,500.00', '2,96,500.00'],
  ['12/03/26', 'CHQ RET / UPI REV 407112345678 GAMMA TRADERS', '407112345678', '12/03/26', '29,500.00', '', '2,67,000.00'],
];

function rowsToPaidInvoices(rows: string[][]): PaidInvoiceRecord[] {
  const detected = detectHeaderRow(rows);
  const map = autoMapColumns(detected.headers, PAID_INVOICE_COLUMN_SPECS);
  const missing = ['invoiceNumber', 'invoiceValue'].filter((k) => !map[k]);
  if (missing.length > 0) {
    throw new Error(`Missing required paid-invoice column(s): ${missing.join(', ')}. Detected: ${detected.headers.slice(0, 8).join(', ')}`);
  }
  const idx = (k: string) => (map[k] ? detected.headers.indexOf(map[k]!) : -1);
  const get = (cells: string[], k: string) => {
    const i = idx(k);
    return i >= 0 ? (cells[i] ?? '').trim() : '';
  };

  return detected.dataRows.map((cells, i) => ({
    id: `INV-${i + 1}`,
    sourceRowNumber: detected.headerRowIndex + 2 + i,
    invoiceNumber: get(cells, 'invoiceNumber'),
    customerName: get(cells, 'customerName') || 'Customer',
    invoiceDate: parseIndianDate(get(cells, 'invoiceDate')),
    markedPaidDate: parseIndianDate(get(cells, 'markedPaidDate')),
    referenceHint: get(cells, 'referenceHint'),
    taxableValuePaisa: parseRupeesToPaisa(get(cells, 'taxableValue')).paisa ?? 0,
    invoiceValuePaisa: parseRupeesToPaisa(get(cells, 'invoiceValue')).paisa ?? 0,
  }));
}

const BUCKET_META: Record<PaymentAuditBucket, { label: string; tone: string }> = {
  CONFIRMED_EXACT: { label: 'Confirmed', tone: 'bg-ok/10 text-ok' },
  CONFIRMED_REF: { label: 'Confirmed (UTR)', tone: 'bg-ok/10 text-ok' },
  CONFIRMED_TDS_ADJUSTED: { label: 'TDS Adjusted', tone: 'bg-warn/10 text-warn' },
  BANK_REVERSAL_SUSPECTED: { label: 'Reversal / Bounce', tone: 'bg-vermilion/10 text-vermilion' },
  PARTIAL_OR_UNLINKED: { label: 'Partial / Diff', tone: 'bg-warn/10 text-warn' },
  DUPLICATE_CREDIT: { label: 'Duplicate Credit', tone: 'bg-info/10 text-info' },
  NO_BANK_CREDIT_FOUND: { label: 'No Credit Found', tone: 'bg-vermilion/10 text-vermilion' },
};

export function PaymentAuditClient() {
  const [invoices, setInvoices] = useState<PaidInvoiceRecord[] | null>(null);
  const [invLabel, setInvLabel] = useState('');
  const [txns, setTxns] = useState<BankTxn[] | null>(null);
  const [bankLabel, setBankLabel] = useState('');
  const [bankHint, setBankHint] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'RISK' | PaymentAuditBucket>('ALL');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadSample = () => {
    setError(null);
    setInvoices(rowsToPaidInvoices(SAMPLE_PAID_INVOICES));
    setInvLabel('sample-marked-paid.xlsx');
    const bank = parseBankStatementRows(SAMPLE_HDFC_BANK);
    setTxns(bank.txns);
    setBankLabel('sample-hdfc-march.csv');
    setBankHint(bank.bankHint);
  };

  const handleInvoices = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const parsed = await parseSpreadsheetFile(file);
      setInvoices(rowsToPaidInvoices(parsed.rows));
      setInvLabel(file.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to parse paid invoices file.');
    } finally {
      setBusy(false);
    }
  };

  const handleBank = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const parsed = await parseSpreadsheetFile(file);
      const bank = parseBankStatementRows(parsed.rows);
      setTxns(bank.txns);
      setBankLabel(file.name);
      setBankHint(bank.bankHint);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to parse bank statement.');
    } finally {
      setBusy(false);
    }
  };

  const audit = useMemo(() => {
    if (!invoices || !txns) return null;
    return auditPaidInvoicesAgainstBank(invoices, txns);
  }, [invoices, txns]);

  const visible = useMemo(() => {
    if (!audit) return [];
    if (filter === 'ALL') return audit.results;
    if (filter === 'RISK') {
      return audit.results.filter(
        (r) => r.bucket !== 'CONFIRMED_EXACT' && r.bucket !== 'CONFIRMED_REF',
      );
    }
    return audit.results.filter((r) => r.bucket === filter);
  }, [audit, filter]);

  const exportHeaders = [
    'Status',
    'Invoice #',
    'Customer',
    'Invoice Value ₹',
    'Bank Credit ₹',
    'Bank Date',
    'Implied TDS %',
    'Delta ₹',
    'Narration / Ref',
    'Findings',
  ];

  const exportRows = () =>
    (audit?.results ?? []).map((r) => [
      BUCKET_META[r.bucket].label,
      r.invoice.invoiceNumber,
      r.invoice.customerName,
      (r.invoice.invoiceValuePaisa / 100).toFixed(2),
      r.matchedTxn ? (r.matchedTxn.creditPaisa / 100).toFixed(2) : '',
      r.matchedTxn?.date ?? '',
      r.impliedTdsBps ? (r.impliedTdsBps / 100).toFixed(1) : '',
      r.deltaPaisa !== null ? (r.deltaPaisa / 100).toFixed(2) : '',
      r.matchedTxn ? `${r.matchedTxn.refNo} ${r.matchedTxn.narration}`.trim() : '',
      r.findings.map((f) => `[${f.ruleId}] ${f.message}`).join(' | '),
    ]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-ink-secondary">
            <span>1. Invoices Marked Paid</span>
            {invLabel && <span className="font-mono-data text-[11px] text-ok">{invLabel} ({invoices?.length})</span>}
          </div>
          <FileDropzone
            accept=".csv,.xlsx,.xls"
            hint="Sales / Paid invoices CSV or XLSX (needs Invoice No & Total)."
            busy={busy}
            onFile={handleInvoices}
            onSample={loadSample}
            sampleLabel="Load ₹3.8L ghost-paid demo"
          />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-ink-secondary">
            <span>2. Bank Statement (CSV/XLSX)</span>
            {bankLabel && (
              <span className="font-mono-data text-[11px] text-ok">
                {bankHint} · {txns?.length} rows
              </span>
            )}
          </div>
          <FileDropzone
            accept=".csv,.xlsx,.xls"
            hint="HDFC, ICICI, SBI, Axis, or Generic CSV/XLSX (no PDF passwords)."
            busy={busy}
            onFile={handleBank}
            onSample={loadSample}
            sampleLabel="Load sample HDFC statement"
          />
        </div>
      </div>

      {error && <div className="rounded-lg border border-vermilion/30 bg-vermilion/5 px-3.5 py-2.5 text-xs text-vermilion">{error}</div>}

      {!audit && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={loadSample}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-surface px-4 py-2 text-xs font-medium hover:border-brass"
          >
            <Sparkles className="h-3.5 w-3.5 text-brass" />
            Run demo payment audit (catches bounce + TDS + missing ₹3.8L)
          </button>
        </div>
      )}

      {audit && (
        <section className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="rounded-xl border border-rule bg-surface p-3"><div className="text-[11px] text-ok">Confirmed</div><div className="mt-1 font-mono-data text-lg font-semibold text-ok">{audit.summary.confirmedCount}</div></div>
            <div className="rounded-xl border border-rule bg-surface p-3"><div className="text-[11px] text-warn">TDS Adjusted</div><div className="mt-1 font-mono-data text-lg font-semibold text-warn">{audit.summary.tdsAdjustedCount}</div></div>
            <div className="rounded-xl border border-rule bg-surface p-3"><div className="text-[11px] text-vermilion">Reversal / Bounce</div><div className="mt-1 font-mono-data text-lg font-semibold text-vermilion">{audit.summary.reversalCount}</div></div>
            <div className="rounded-xl border border-rule bg-surface p-3"><div className="text-[11px] text-vermilion">No Credit Found</div><div className="mt-1 font-mono-data text-lg font-semibold text-vermilion">{audit.summary.missingCreditCount}</div></div>
            <div className="rounded-xl border border-rule bg-surface p-3"><div className="text-[11px] text-vermilion">Unverified ₹</div><div className="mt-1 font-mono-data text-sm font-semibold text-vermilion">{formatInr(audit.summary.unverifiedAmountPaisa)}</div></div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {([['ALL', 'All'], ['RISK', 'Needs Review'], ['NO_BANK_CREDIT_FOUND', 'No Credit'], ['BANK_REVERSAL_SUSPECTED', 'Reversals']] as const).map(([k, lbl]) => (
                <button key={k} type="button" onClick={() => setFilter(k)} className={`rounded-full px-3 py-1 text-xs font-medium ${filter === k ? 'bg-ink text-paper' : 'border border-rule bg-surface text-ink-secondary'}`}>{lbl}</button>
              ))}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => exportSafeCsv('takhti-payment-audit.csv', exportHeaders, exportRows())} className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-surface px-3 py-1.5 text-xs font-medium hover:border-brass"><Download className="h-3.5 w-3.5" /> CSV</button>
              <button type="button" onClick={() => void exportSafeXlsx('takhti-payment-audit.xlsx', 'Payment Audit', exportHeaders, exportRows())} className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-paper hover:opacity-90"><Download className="h-3.5 w-3.5" /> XLSX</button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-rule bg-surface">
            <table className="w-full min-w-[860px] border-collapse text-left text-xs">
              <thead className="border-b border-rule bg-sunk/70 text-[11px] uppercase text-ink-secondary">
                <tr>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Invoice / Customer</th>
                  <th className="px-3 py-2.5 text-right">Invoice ₹</th>
                  <th className="px-3 py-2.5 text-right">Bank Credit ₹</th>
                  <th className="px-3 py-2.5">Date / Ref</th>
                  <th className="px-3 py-2.5">Findings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule/70">
                {visible.map((r) => {
                  const meta = BUCKET_META[r.bucket];
                  return (
                    <tr key={r.invoice.id} className="align-top hover:bg-paper/70">
                      <td className="px-3 py-2.5">
                        <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${meta.tone}`}>
                          {r.bucket === 'CONFIRMED_EXACT' || r.bucket === 'CONFIRMED_REF' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : r.bucket === 'NO_BANK_CREDIT_FOUND' || r.bucket === 'BANK_REVERSAL_SUSPECTED' ? (
                            <XCircle className="h-3 w-3" />
                          ) : (
                            <AlertTriangle className="h-3 w-3" />
                          )}
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-mono-data font-medium text-ink">{r.invoice.invoiceNumber}</div>
                        <div className="text-[11px] text-ink-secondary">{r.invoice.customerName}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-data">{formatInr(r.invoice.invoiceValuePaisa)}</td>
                      <td className="px-3 py-2.5 text-right font-mono-data">{r.matchedTxn ? formatInr(r.matchedTxn.creditPaisa) : '—'}</td>
                      <td className="px-3 py-2.5 font-mono-data text-[11px] text-ink-secondary">
                        {r.matchedTxn ? (
                          <div>
                            <div>{r.matchedTxn.date ?? '—'}</div>
                            <div className="max-w-[160px] truncate text-[10px] text-ink-muted">{r.matchedTxn.refNo || r.matchedTxn.narration}</div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="max-w-xs px-3 py-2.5 text-[11px] text-ink-secondary">
                        {r.findings.length === 0 ? (
                          <span className="text-ink-muted">Non-reversed credit matched.</span>
                        ) : (
                          r.findings.map((f, i) => (
                            <div key={`${f.ruleId}-${i}`}>
                              <span className="mr-1 rounded bg-sunk px-1 py-0.5 font-mono-data text-[10px]">{f.ruleId}</span>
                              {f.message}
                            </div>
                          ))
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
