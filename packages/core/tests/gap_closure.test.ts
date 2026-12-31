import { describe, expect, it } from 'vitest';
import {
  auditPaidInvoicesAgainstBank,
  buildPendingSnapshot,
  computeGstinChecksum,
  evaluatePendingRollover,
  extractBankRefs,
  lintSalesRegister,
  matchRcmWatchlist,
  parseBankStatementRows,
  parsePendingSnapshotJson,
  type CanonicalInwardDoc,
  type SalesInvoiceRecord,
} from '../src/index.js';

function mkGstin(prefix14: string): string {
  return `${prefix14}${computeGstinChecksum(prefix14)}`;
}

function makeInv(overrides: Partial<SalesInvoiceRecord> = {}): SalesInvoiceRecord {
  return {
    rowIndex: 0,
    sourceRowNumber: 2,
    invoiceNumber: 'INV/26-27/01',
    invoiceDate: '2026-06-01',
    docType: 'INV',
    supplyType: 'B2B',
    supplierGstin: mkGstin('27AABCA1111A1Z'),
    supplierStateCode: '27',
    recipientGstin: mkGstin('27AABCB2222B1Z'),
    recipientName: 'Client Co',
    recipientAddress: 'Mumbai',
    placeOfSupplyStateCode: '27',
    reverseCharge: false,
    hsnOrSac: '998314',
    description: 'IT services',
    quantity: 1,
    uqc: 'NOS',
    rateBps: 1800,
    amounts: {
      taxableValue: 100_000,
      igst: 0,
      cgst: 9_000,
      sgst: 9_000,
      cess: 0,
      totalTax: 18_000,
      invoiceValue: 118_000,
    },
    tcsAmount: 0,
    irnPresent: null,
    ...overrides,
  };
}

describe('T02 TCS, BOS & RCM rules', () => {
  it('flags post-Apr-2025 TCS (Sec 206C(1H) omitted) and stale 1% GST Sec 52 TCS', () => {
    const tcsInv = makeInv({
      tcsAmount: 1_000, // 1% of ₹1,000 taxable
      amounts: {
        taxableValue: 100_000,
        igst: 0,
        cgst: 9_000,
        sgst: 9_000,
        cess: 0,
        totalTax: 18_000,
        invoiceValue: 119_000,
      },
    });
    const res26 = lintSalesRegister([tcsInv], {
      supplierStateCode: '27',
      turnoverTier: 'UP_TO_5CR',
      financialYearStartYear: 2026,
    });
    expect(res26.findings.some((f) => f.ruleId === 'TKT-TCS-001')).toBe(true);
    expect(res26.findings.some((f) => f.ruleId === 'TKT-TAX-001')).toBe(false); // includes TCS cleanly!

    const resEco = lintSalesRegister([tcsInv], {
      supplierStateCode: '27',
      turnoverTier: 'UP_TO_5CR',
      financialYearStartYear: 2026,
      ecommerceTcsMode: true,
    });
    expect(resEco.findings.some((f) => f.ruleId === 'TKT-TCS-003')).toBe(true);

    // 0.5% Sec 52 TCS after July 10, 2024 passes cleanly
    const goodEco = makeInv({
      tcsAmount: 500,
      amounts: {
        taxableValue: 100_000,
        igst: 0,
        cgst: 9_000,
        sgst: 9_000,
        cess: 0,
        totalTax: 18_000,
        invoiceValue: 118_500,
      },
    });
    const resGoodEco = lintSalesRegister([goodEco], {
      supplierStateCode: '27',
      turnoverTier: 'UP_TO_5CR',
      financialYearStartYear: 2026,
      ecommerceTcsMode: true,
    });
    expect(resGoodEco.findings.some((f) => f.ruleId === 'TKT-TCS-003')).toBe(false);
  });

  it('catches BOS with GST, zero-tax INV, RCM with forward-charge tax, and PAN-aware security RCM', () => {
    const bosWithTax = makeInv({ docType: 'BOS' });
    expect(
      lintSalesRegister([bosWithTax], { supplierStateCode: '27', turnoverTier: 'UP_TO_5CR', financialYearStartYear: 2026 })
        .findings.some((f) => f.ruleId === 'TKT-BOS-001'),
    ).toBe(true);

    const zeroInv = makeInv({
      hsnOrSac: '998525', // security services
      supplierGstin: mkGstin('27AABPA1111A1Z'), // Proprietor ('P') -> RCM watch-list fires
      amounts: { taxableValue: 100_000, igst: 0, cgst: 0, sgst: 0, cess: 0, totalTax: 0, invoiceValue: 100_000 },
    });
    const zeroRes = lintSalesRegister([zeroInv], {
      supplierStateCode: '27',
      turnoverTier: 'UP_TO_5CR',
      financialYearStartYear: 2026,
    });
    expect(zeroRes.findings.some((f) => f.ruleId === 'TKT-BOS-002')).toBe(true);
    expect(zeroRes.findings.some((f) => f.ruleId === 'TKT-RCM-002')).toBe(true);

    // Company ('C') security service should NOT trigger RCM watch-list prompt
    expect(matchRcmWatchlist('998525', mkGstin('27AABCA1111A1Z'))).toBeNull();
    expect(matchRcmWatchlist('998525', mkGstin('27AABPA1111A1Z'))?.prefix).toBe('998525');

    const rcmWithTax = makeInv({ reverseCharge: true });
    expect(
      lintSalesRegister([rcmWithTax], { supplierStateCode: '27', turnoverTier: 'UP_TO_5CR', financialYearStartYear: 2026 })
        .findings.some((f) => f.ruleId === 'TKT-RCM-001'),
    ).toBe(true);
  });
});

describe('T12 Bank Statement <-> Paid Invoice Audit', () => {
  it('extracts UPI/NEFT refs, detects reversals, matches TDS 194J, and flags ghost-paid ₹3.8L', () => {
    expect(extractBankRefs('UPI/P2A/407112345678/GAMMA', '')).toContain('407112345678');
    const { txns, bankHint } = parseBankStatementRows([
      ['Date', 'Narration', 'Chq/Ref No.', 'Value Dt', 'Withdrawal Amt', 'Deposit Amt', 'Closing Balance'],
      ['05/03/26', 'NEFT CR-SBIN0001234-ALPHA-UTR26030511223344', 'UTR26030511223344', '05/03/26', '', '59,000.00', '1,00,000.00'],
      ['10/03/26', 'NEFT CR-ICIC0004321-BETA', 'ICIN260310998877', '10/03/26', '', '1,08,000.00', '2,08,000.00'],
      ['11/03/26', 'UPI/P2A/407112345678/GAMMA', '407112345678', '11/03/26', '', '29,500.00', '2,37,500.00'],
      ['12/03/26', 'UPI REV 407112345678 GAMMA', '407112345678', '12/03/26', '29,500.00', '', '2,08,000.00'],
    ]);
    expect(bankHint).toBe('HDFC-style');

    const audit = auditPaidInvoicesAgainstBank(
      [
        { id: '1', sourceRowNumber: 2, invoiceNumber: 'I1', customerName: 'Alpha', invoiceDate: '2026-03-01', markedPaidDate: '2026-03-05', referenceHint: 'UTR26030511223344', taxableValuePaisa: 5_000_000, invoiceValuePaisa: 5_900_000 },
        { id: '2', sourceRowNumber: 3, invoiceNumber: 'I2', customerName: 'Beta', invoiceDate: '2026-03-03', markedPaidDate: '2026-03-10', referenceHint: '', taxableValuePaisa: 10_000_000, invoiceValuePaisa: 11_800_000 },
        { id: '3', sourceRowNumber: 4, invoiceNumber: 'I3', customerName: 'Gamma', invoiceDate: '2026-03-04', markedPaidDate: '2026-03-11', referenceHint: '407112345678', taxableValuePaisa: 2_500_000, invoiceValuePaisa: 2_950_000 },
        { id: '4', sourceRowNumber: 5, invoiceNumber: 'I4', customerName: 'Delta', invoiceDate: '2026-03-06', markedPaidDate: '2026-03-15', referenceHint: '', taxableValuePaisa: 32_203_390, invoiceValuePaisa: 38_000_000 },
      ],
      txns,
    );

    expect(audit.results[0]?.bucket).toBe('CONFIRMED_REF');
    expect(audit.results[1]?.bucket).toBe('CONFIRMED_TDS_ADJUSTED');
    expect(audit.results[1]?.impliedTdsBps).toBe(1000); // 10% Sec 194J
    expect(audit.results[2]?.bucket).toBe('BANK_REVERSAL_SUSPECTED');
    expect(audit.results[3]?.bucket).toBe('NO_BANK_CREDIT_FOUND');
    expect(audit.summary.missingCreditCount).toBe(1);
    expect(audit.summary.reversalCount).toBe(1);
  });
});

describe('T05 Pending IMS Snapshot Rollover', () => {
  it('flags overdue carried credit notes, resolved items, and blocks cross-client mixups', () => {
    const crn: CanonicalInwardDoc = {
      id: 'P1',
      source: 'GSTR2B',
      supplierGstin: '27AABCK1111B1Z5',
      supplierName: 'Kaveri',
      docType: 'CRN',
      docNumber: 'CN-01',
      normalizedDocNumber: 'CN1',
      docDate: '2026-10-10',
      reverseCharge: false,
      itcAvailable: 'Y',
      amounts: { taxableValue: 10000, igst: 0, cgst: 900, sgst: 900, cess: 0, totalTax: 1800, invoiceValue: 11800 },
    };

    const snap = buildPendingSnapshot({
      recipientGstin: '27AAPFU0939F1ZV',
      snapshotPeriod: '2026-11',
      exportedAt: '2026-11-20',
      pairs: [
        {
          bucket: 'MISSING_IN_BOOKS',
          matchPass: 'NONE',
          booksDoc: null,
          portalDoc: crn,
          deltas: null,
          suggestedImsAction: 'P',
          imsNotes: [],
          findings: [],
        },
      ],
    });
    const parsed = parsePendingSnapshotJson(JSON.parse(JSON.stringify(snap)));
    expect(parsed.items).toHaveLength(1);

    const rollover = evaluatePendingRollover(parsed, [crn], '27AAPFU0939F1ZV', '2026-12');
    expect(rollover.overdueCreditNotes).toHaveLength(1);
    expect(rollover.findings.some((f) => f.ruleId === 'TKT-IMS-004')).toBe(true);

    const mismatch = evaluatePendingRollover(parsed, [crn], '29DIFFERENT1Z5', '2026-12');
    expect(mismatch.crossClientMismatch).toBe(true);

    const resolved = evaluatePendingRollover(parsed, [], '27AAPFU0939F1ZV', '2026-12');
    expect(resolved.resolvedSincePrior).toHaveLength(1);
    expect(resolved.findings.some((f) => f.ruleId === 'TKT-IMS-006')).toBe(true);
  });
});
