import { formatInr, roundHalfUpDiv } from '../money.js';
import type {
  BankTxn,
  PaidInvoiceRecord,
  PaymentAuditResult,
  PaymentAuditSummary,
} from '../types.js';

export const DEFAULT_TDS_RATES_BPS = [10, 100, 200, 500, 1000] as const; // 0.1%, 1%, 2%, 5%, 10%

function daysBetween(a: string | null, b: string | null): number | null {
  if (!a || !b) return null;
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round(
    (Date.UTC(ay ?? 0, (am ?? 1) - 1, ad ?? 1) - Date.UTC(by ?? 0, (bm ?? 1) - 1, bd ?? 1)) / 86_400_000,
  );
}

function normToken(s: string): string {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * 4-pass deterministic bank-credit audit for invoices marked Paid (T12).
 * Only matches Deposit/Credit rows; flags bounced/reversed credits & TDS-adjusted matches.
 */
export function auditPaidInvoicesAgainstBank(
  invoices: PaidInvoiceRecord[],
  txns: BankTxn[],
  options: {
    amountTolerancePaisa?: number;
    dateWindowDays?: number;
    tdsRatesBps?: readonly number[];
  } = {},
): { results: PaymentAuditResult[]; summary: PaymentAuditSummary } {
  const tolerance = options.amountTolerancePaisa ?? 200; // ₹2.00 default
  const dateWindow = options.dateWindowDays ?? 10;
  const tdsRates = options.tdsRatesBps ?? DEFAULT_TDS_RATES_BPS;

  const credits = txns.filter((t) => t.creditPaisa > 0);
  const assignedTxnCount = new Map<string, number>();
  const results: PaymentAuditResult[] = [];

  const inDateWindow = (inv: PaidInvoiceRecord, txn: BankTxn): boolean => {
    if (!txn.date) return true;
    const anchor = inv.markedPaidDate ?? inv.invoiceDate;
    if (!anchor) return true;
    const diff = daysBetween(txn.date, anchor);
    if (diff === null) return true;
    if (inv.markedPaidDate) return Math.abs(diff) <= dateWindow;
    // If only invoice date exists, credit can arrive from -2d (advance) up to +90d
    return diff >= -2 && diff <= 90;
  };

  for (const inv of invoices) {
    const cleanRefHint = normToken(inv.referenceHint);
    const cleanInvNo = normToken(inv.invoiceNumber);

    // Pass 1: Explicit reference hint or invoice number present in bank narration/ref
    const refHits = credits.filter((t) => {
      const hay = normToken(`${t.refNo} ${t.narration}`);
      if (cleanRefHint.length >= 6 && hay.includes(cleanRefHint)) return true;
      if (cleanInvNo.length >= 5 && hay.includes(cleanInvNo)) return true;
      return false;
    });

    if (refHits.length >= 1) {
      const hit = refHits[0]!;
      assignedTxnCount.set(hit.id, (assignedTxnCount.get(hit.id) ?? 0) + 1);
      if (hit.isReversedPair || hit.isReversalKeyword) {
        results.push({
          invoice: inv,
          bucket: 'BANK_REVERSAL_SUSPECTED',
          matchedTxn: hit,
          impliedTdsBps: null,
          impliedTdsPaisa: null,
          deltaPaisa: inv.invoiceValuePaisa - hit.creditPaisa,
          findings: [
            {
              ruleId: 'TKT-BNK-002',
              severity: 'error',
              rowIndex: inv.sourceRowNumber,
              sourceRowNumber: inv.sourceRowNumber,
              message: `Reference matched credit ${formatInr(hit.creditPaisa)} on ${hit.date ?? '—'}, but a matching reversal/bounce/return was detected.`,
              suggestion: 'Verify with bank before treating this invoice as settled.',
            },
          ],
        });
        continue;
      }
      if (Math.abs(hit.creditPaisa - inv.invoiceValuePaisa) <= tolerance) {
        results.push({
          invoice: inv,
          bucket: 'CONFIRMED_REF',
          matchedTxn: hit,
          impliedTdsBps: null,
          impliedTdsPaisa: null,
          deltaPaisa: inv.invoiceValuePaisa - hit.creditPaisa,
          findings: [],
        });
        continue;
      }
      // Check TDS match on reference hit
      const tdsHit = findTdsRate(inv, hit.creditPaisa, tdsRates, tolerance);
      if (tdsHit) {
        results.push({
          invoice: inv,
          bucket: 'CONFIRMED_TDS_ADJUSTED',
          matchedTxn: hit,
          impliedTdsBps: tdsHit.bps,
          impliedTdsPaisa: tdsHit.tdsPaisa,
          deltaPaisa: inv.invoiceValuePaisa - hit.creditPaisa,
          findings: [
            {
              ruleId: 'TKT-BNK-003',
              severity: 'warning',
              rowIndex: inv.sourceRowNumber,
              sourceRowNumber: inv.sourceRowNumber,
              message: `Credit ${formatInr(hit.creditPaisa)} matches net of ~${(tdsHit.bps / 100).toFixed(1)}% TDS (${formatInr(tdsHit.tdsPaisa)}) on taxable value.`,
              suggestion: 'Confirm TDS credit in Form 26AS / AIS.',
            },
          ],
        });
        continue;
      }
      results.push({
        invoice: inv,
        bucket: 'PARTIAL_OR_UNLINKED',
        matchedTxn: hit,
        impliedTdsBps: null,
        impliedTdsPaisa: null,
        deltaPaisa: inv.invoiceValuePaisa - hit.creditPaisa,
        findings: [
          {
            ruleId: 'TKT-BNK-004',
            severity: 'warning',
            rowIndex: inv.sourceRowNumber,
            sourceRowNumber: inv.sourceRowNumber,
            message: `Reference matched credit ${formatInr(hit.creditPaisa)}, which differs from invoice ${formatInr(inv.invoiceValuePaisa)} by ${formatInr(inv.invoiceValuePaisa - hit.creditPaisa)}.`,
            suggestion: 'Check for partial payment, short deduction, or payment-gateway MDR fee.',
          },
        ],
      });
      continue;
    }

    // Pass 2: Exact amount match inside date window
    const exactHits = credits.filter(
      (t) => Math.abs(t.creditPaisa - inv.invoiceValuePaisa) <= tolerance && inDateWindow(inv, t),
    );
    if (exactHits.length >= 1) {
      const hit = exactHits.find((t) => !t.isReversedPair && !t.isReversalKeyword) ?? exactHits[0]!;
      assignedTxnCount.set(hit.id, (assignedTxnCount.get(hit.id) ?? 0) + 1);
      if (hit.isReversedPair || hit.isReversalKeyword) {
        results.push({
          invoice: inv,
          bucket: 'BANK_REVERSAL_SUSPECTED',
          matchedTxn: hit,
          impliedTdsBps: null,
          impliedTdsPaisa: null,
          deltaPaisa: inv.invoiceValuePaisa - hit.creditPaisa,
          findings: [
            {
              ruleId: 'TKT-BNK-002',
              severity: 'error',
              rowIndex: inv.sourceRowNumber,
              sourceRowNumber: inv.sourceRowNumber,
              message: `Credit ${formatInr(hit.creditPaisa)} on ${hit.date ?? '—'} was followed by a reversal/bounce debit.`,
              suggestion: 'Do NOT treat this invoice as paid until net cleared credit is confirmed.',
            },
          ],
        });
      } else {
        results.push({
          invoice: inv,
          bucket: 'CONFIRMED_EXACT',
          matchedTxn: hit,
          impliedTdsBps: null,
          impliedTdsPaisa: null,
          deltaPaisa: inv.invoiceValuePaisa - hit.creditPaisa,
          findings: [],
        });
      }
      continue;
    }

    // Pass 3: TDS-adjusted credit match inside date window
    const tdsMatch = credits
      .filter((t) => !t.isReversedPair && !t.isReversalKeyword && inDateWindow(inv, t))
      .map((t) => ({ txn: t, tds: findTdsRate(inv, t.creditPaisa, tdsRates, tolerance) }))
      .find((x) => x.tds !== null);

    if (tdsMatch?.tds) {
      assignedTxnCount.set(tdsMatch.txn.id, (assignedTxnCount.get(tdsMatch.txn.id) ?? 0) + 1);
      results.push({
        invoice: inv,
        bucket: 'CONFIRMED_TDS_ADJUSTED',
        matchedTxn: tdsMatch.txn,
        impliedTdsBps: tdsMatch.tds.bps,
        impliedTdsPaisa: tdsMatch.tds.tdsPaisa,
        deltaPaisa: inv.invoiceValuePaisa - tdsMatch.txn.creditPaisa,
        findings: [
          {
            ruleId: 'TKT-BNK-003',
            severity: 'warning',
            rowIndex: inv.sourceRowNumber,
            sourceRowNumber: inv.sourceRowNumber,
            message: `Credit ${formatInr(tdsMatch.txn.creditPaisa)} on ${tdsMatch.txn.date ?? '—'} matches net of ~${(tdsMatch.tds.bps / 100).toFixed(1)}% TDS (${formatInr(tdsMatch.tds.tdsPaisa)}).`,
            suggestion: 'Confirm TDS deduction appears in Form 26AS / AIS.',
          },
        ],
      });
      continue;
    }

    // Unmatched! (The ₹3.8L Zoho alarm)
    results.push({
      invoice: inv,
      bucket: 'NO_BANK_CREDIT_FOUND',
      matchedTxn: null,
      impliedTdsBps: null,
      impliedTdsPaisa: null,
      deltaPaisa: inv.invoiceValuePaisa,
      findings: [
        {
          ruleId: 'TKT-BNK-001',
          severity: 'error',
          rowIndex: inv.sourceRowNumber,
          sourceRowNumber: inv.sourceRowNumber,
          message: `Marked Paid (${formatInr(inv.invoiceValuePaisa)}), but NO matching non-reversed bank credit was found in this statement.`,
          suggestion: 'Check payment-gateway batch settlement report, cash receipt, or widen statement date range.',
        },
      ],
    });
  }

  // Flag duplicate credit allocations (same bank txn matched to >= 2 invoices)
  for (const r of results) {
    if (r.matchedTxn && (assignedTxnCount.get(r.matchedTxn.id) ?? 0) > 1 && r.bucket !== 'BANK_REVERSAL_SUSPECTED') {
      r.bucket = 'DUPLICATE_CREDIT';
      r.findings.push({
        ruleId: 'TKT-BNK-005',
        severity: 'warning',
        rowIndex: r.invoice.sourceRowNumber,
        sourceRowNumber: r.invoice.sourceRowNumber,
        message: `Bank credit ${formatInr(r.matchedTxn.creditPaisa)} (${r.matchedTxn.date ?? '—'}) is mapped to multiple paid invoices.`,
        suggestion: 'Verify whether one invoice was double-marked or paid via a separate transaction.',
      });
    }
  }

  const summary: PaymentAuditSummary = {
    totalInvoices: invoices.length,
    confirmedCount: results.filter((r) => r.bucket === 'CONFIRMED_EXACT' || r.bucket === 'CONFIRMED_REF').length,
    tdsAdjustedCount: results.filter((r) => r.bucket === 'CONFIRMED_TDS_ADJUSTED').length,
    missingCreditCount: results.filter((r) => r.bucket === 'NO_BANK_CREDIT_FOUND').length,
    reversalCount: results.filter((r) => r.bucket === 'BANK_REVERSAL_SUSPECTED').length,
    unverifiedAmountPaisa: results
      .filter((r) => r.bucket !== 'CONFIRMED_EXACT' && r.bucket !== 'CONFIRMED_REF' && r.bucket !== 'CONFIRMED_TDS_ADJUSTED')
      .reduce((acc, r) => acc + r.invoice.invoiceValuePaisa, 0),
  };

  return { results, summary };
}

function findTdsRate(
  inv: PaidInvoiceRecord,
  creditPaisa: number,
  ratesBps: readonly number[],
  tolerancePaisa: number,
): { bps: number; tdsPaisa: number } | null {
  if (inv.taxableValuePaisa <= 0 || creditPaisa >= inv.invoiceValuePaisa) return null;
  for (const bps of ratesBps) {
    const tdsPaisa = roundHalfUpDiv(inv.taxableValuePaisa * bps, 10_000);
    const expectedNet = inv.invoiceValuePaisa - tdsPaisa;
    if (Math.abs(creditPaisa - expectedNet) <= tolerancePaisa) {
      return { bps, tdsPaisa };
    }
  }
  return null;
}
