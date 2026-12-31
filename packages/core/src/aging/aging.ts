import { MSMED_SEC16_MULTIPLIER } from '../constants/meta.js';
import { roundHalfUpDiv } from '../money.js';
import type { AgingResult, Finding, IsoDate, MsmedScheduleRow, Paisa, PayableRecord } from '../types.js';

function toUtcMs(iso: IsoDate): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1);
}

function fromUtcMs(ms: number): IsoDate {
  const d = new Date(ms);
  return `${String(d.getUTCFullYear()).padStart(4, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function addDaysIso(iso: IsoDate, days: number): IsoDate {
  return fromUtcMs(toUtcMs(iso) + days * 86_400_000);
}

export function diffDaysIso(later: IsoDate, earlier: IsoDate): number {
  return Math.round((toUtcMs(later) - toUtcMs(earlier)) / 86_400_000);
}

function fyEndFor(iso: IsoDate): IsoDate {
  const [y, m] = iso.split('-').map(Number);
  const year = y ?? 0;
  const month = m ?? 1;
  const endYear = month >= 4 ? year + 1 : year;
  return `${endYear}-03-31`;
}

function daysInCalendarMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

/**
 * Evaluates 180-day ITC reversal (TKT-AGE-001) & Sec 43B(h) MSME disallowance (TKT-AGE-002).
 */
export function evaluatePayableAging(records: PayableRecord[], asOfDate: IsoDate): AgingResult[] {
  return records.map((record) => {
    const findings: Finding[] = [];
    const unpaid = record.amountUnpaid > 0 && !record.paidDate;

    // --- 180-day ITC reversal (CGST Sec 16(2) second proviso / Rule 37) ---
    let itc180DueDate: IsoDate | null = null;
    let daysSinceInvoice: number | null = null;
    let itc180Status: AgingResult['itc180Status'] = 'UNKNOWN';

    if (!unpaid) {
      itc180Status = 'PAID';
    } else if (record.invoiceDate) {
      daysSinceInvoice = diffDaysIso(asOfDate, record.invoiceDate);
      itc180DueDate = addDaysIso(record.invoiceDate, 180);
      if (record.itcClaimed <= 0) {
        itc180Status = 'OK';
      } else if (daysSinceInvoice >= 180) {
        itc180Status = 'OVERDUE_REVERSAL_DUE';
        findings.push({
          ruleId: 'TKT-AGE-001',
          severity: 'error',
          rowIndex: record.rowIndex,
          sourceRowNumber: record.sourceRowNumber,
          message: `Unpaid for ${daysSinceInvoice} days since invoice date — 180-day ITC reversal threshold crossed.`,
          suggestion: 'Reverse unpaid-proportion ITC in GSTR-3B Table 4(B)(2) (re-claimable once paid).',
          citation: 'CGST Sec 16(2) / Rule 37',
        });
      } else if (daysSinceInvoice >= 150) {
        itc180Status = 'APPROACHING';
        findings.push({
          ruleId: 'TKT-AGE-001',
          severity: 'warning',
          rowIndex: record.rowIndex,
          sourceRowNumber: record.sourceRowNumber,
          message: `Unpaid for ${daysSinceInvoice} days — only ${180 - daysSinceInvoice} day(s) left before 180-day ITC reversal.`,
          suggestion: `Pay supplier by ${itc180DueDate} to avoid temporary ITC reversal.`,
          citation: 'CGST Sec 16(2) / Rule 37',
        });
      } else {
        itc180Status = 'OK';
      }
    }

    // --- Section 43B(h) MSME Payment Rule (Micro & Small only) ---
    let sec43bhStatus: AgingResult['sec43bhStatus'] = 'NOT_APPLICABLE';
    let sec43bhDueDate: IsoDate | null = null;
    let daysSinceAcceptance: number | null = null;

    if (record.udyamClass === 'MEDIUM') {
      sec43bhStatus = 'NOT_APPLICABLE';
    } else if (!unpaid) {
      sec43bhStatus = 'PAID';
    } else {
      const startDate = record.acceptanceDate ?? record.invoiceDate;
      if (startDate && !record.acceptanceDate) {
        findings.push({
          ruleId: 'TKT-AGE-002',
          severity: 'info',
          rowIndex: record.rowIndex,
          sourceRowNumber: record.sourceRowNumber,
          message: 'Acceptance date missing — using invoice date as fallback for Sec 43B(h) calculation.',
        });
      }
      if (record.udyamClass === 'UNKNOWN') {
        sec43bhStatus = 'CHECK_UDYAM';
      } else if (startDate) {
        const maxDays = record.hasWrittenAgreement
          ? Math.min(Math.max(record.agreedDueDays ?? 45, 1), 45)
          : 15;
        sec43bhDueDate = addDaysIso(startDate, maxDays);
        daysSinceAcceptance = diffDaysIso(asOfDate, startDate);
        const fyEnd = fyEndFor(startDate);
        if (asOfDate > sec43bhDueDate && sec43bhDueDate <= fyEnd && asOfDate >= fyEnd) {
          sec43bhStatus = 'DISALLOWED_MAR31';
          findings.push({
            ruleId: 'TKT-AGE-002',
            severity: 'error',
            rowIndex: record.rowIndex,
            sourceRowNumber: record.sourceRowNumber,
            message: `Unpaid past ${maxDays}-day limit and March 31 cutoff (${fyEnd}) — expense disallowed under Sec 43B(h) for that FY.`,
            suggestion: 'Deduction shifts to the FY in which payment is actually made (no ITR-filing grace period).',
            citation: 'Income Tax Act Sec 43B(h) / MSMED Sec 15',
          });
        } else if (asOfDate > sec43bhDueDate) {
          sec43bhStatus = 'OVERDUE';
          findings.push({
            ruleId: 'TKT-AGE-002',
            severity: 'warning',
            rowIndex: record.rowIndex,
            sourceRowNumber: record.sourceRowNumber,
            message: `Overdue past ${maxDays}-day MSMED Sec 15 limit (due ${sec43bhDueDate}).`,
            suggestion: `Settle before ${fyEnd} to prevent Sec 43B(h) disallowance. Compound interest may apply under Sec 16.`,
            citation: 'Income Tax Act Sec 43B(h) / MSMED Sec 15',
          });
        } else if (diffDaysIso(sec43bhDueDate, asOfDate) <= 10) {
          sec43bhStatus = 'APPROACHING';
          findings.push({
            ruleId: 'TKT-AGE-002',
            severity: 'warning',
            rowIndex: record.rowIndex,
            sourceRowNumber: record.sourceRowNumber,
            message: `Due in ${diffDaysIso(sec43bhDueDate, asOfDate)} day(s) under ${maxDays}-day MSME limit (${sec43bhDueDate}).`,
            citation: 'MSMED Sec 15 / Income Tax Sec 43B(h)',
          });
        } else {
          sec43bhStatus = 'OK';
        }
      }
    }

    return {
      record,
      daysSinceInvoice,
      daysSinceAcceptance,
      itc180Status,
      itc180DueDate,
      sec43bhStatus,
      sec43bhDueDate,
      findings,
    };
  });
}

/**
 * MSMED Act Section 16 compound interest calculator (monthly rests at 3x RBI Bank Rate).
 */
export function computeMsmedSec16Interest(params: {
  principalPaisa: Paisa;
  acceptanceDate: IsoDate;
  hasWrittenAgreement: boolean;
  agreedDueDays?: number;
  endDate: IsoDate;
  rbiBankRateBps: number; // default 625 (6.25%)
}): {
  dueDate: IsoDate;
  appointedDay: IsoDate;
  annualRateBps: number;
  totalInterestPaisa: Paisa;
  totalPayablePaisa: Paisa;
  overdueDays: number;
  schedule: MsmedScheduleRow[];
} {
  const maxDays = params.hasWrittenAgreement
    ? Math.min(Math.max(params.agreedDueDays ?? 45, 1), 45)
    : 15;
  const dueDate = addDaysIso(params.acceptanceDate, maxDays);
  const appointedDay = addDaysIso(dueDate, 1);
  const annualRateBps = params.rbiBankRateBps * MSMED_SEC16_MULTIPLIER;

  if (params.endDate < appointedDay || params.principalPaisa <= 0) {
    return {
      dueDate,
      appointedDay,
      annualRateBps,
      totalInterestPaisa: 0,
      totalPayablePaisa: Math.max(0, params.principalPaisa),
      overdueDays: 0,
      schedule: [],
    };
  }

  const schedule: MsmedScheduleRow[] = [];
  let running = params.principalPaisa;
  let cursor = appointedDay;

  while (cursor <= params.endDate) {
    const [cy, cm, cd] = cursor.split('-').map(Number);
    const y = cy ?? 0;
    const m = cm ?? 1;
    const d = cd ?? 1;
    const dim = daysInCalendarMonth(y, m);
    const monthEnd = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(dim).padStart(2, '0')}`;
    const periodEnd = params.endDate < monthEnd ? params.endDate : monthEnd;
    const days = diffDaysIso(periodEnd, cursor) + 1;

    // Full calendar month rest = principal * (rate/12); partial month pro-rated by days/dim
    const fullMonthNumerator = running * annualRateBps;
    const interest =
      d === 1 && days === dim
        ? roundHalfUpDiv(fullMonthNumerator, 10_000 * 12)
        : roundHalfUpDiv(fullMonthNumerator * days, 10_000 * 12 * dim);

    const closing = running + interest;
    schedule.push({
      periodStart: cursor,
      periodEnd,
      days,
      openingPaisa: running,
      interestPaisa: interest,
      closingPaisa: closing,
    });
    running = closing;
    cursor = addDaysIso(periodEnd, 1);
  }

  return {
    dueDate,
    appointedDay,
    annualRateBps,
    totalInterestPaisa: running - params.principalPaisa,
    totalPayablePaisa: running,
    overdueDays: diffDaysIso(params.endDate, appointedDay) + 1,
    schedule,
  };
}
