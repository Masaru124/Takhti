import { describe, expect, it } from 'vitest';
import {
  computeMsmedSec16Interest,
  deduplicateFilename,
  evaluatePayableAging,
  normalizeInvoiceNumber,
  parseGstr2bJson,
  reconcileInwardDocs,
  sanitizeFilename,
  type CanonicalInwardDoc,
  type PayableRecord,
} from '../src/index.js';

function mkDoc(overrides: Partial<CanonicalInwardDoc>): CanonicalInwardDoc {
  return {
    id: overrides.id ?? 'B-1',
    source: overrides.source ?? 'BOOKS',
    supplierGstin: '27AABCK1111B1Z5',
    supplierName: 'Kaveri Plastics',
    docType: 'INV',
    docNumber: 'INV/26-27/0042',
    normalizedDocNumber: '',
    docDate: '2026-05-10',
    reverseCharge: false,
    itcAvailable: 'Y',
    amounts: {
      taxableValue: 100_000,
      igst: 0,
      cgst: 9_000,
      sgst: 9_000,
      cess: 0,
      totalTax: 18_000,
      invoiceValue: 118_000,
    },
    ...overrides,
  };
}

describe('invoice normalization', () => {
  it('normalizes delimited FY prefixes and leading zeros without corrupting literal 2627 or internal zeros', () => {
    expect(normalizeInvoiceNumber('INV/26-27/0042').normalized).toBe('INV42');
    expect(normalizeInvoiceNumber('inv-0042').normalized).toBe('INV42');
    expect(normalizeInvoiceNumber('INV-00100').normalized).toBe('INV100');
    expect(normalizeInvoiceNumber('INV-100').normalized).toBe('INV100');
    expect(normalizeInvoiceNumber('INV-1000').normalized).not.toBe(normalizeInvoiceNumber('INV-100').normalized);
    expect(normalizeInvoiceNumber('2627').normalized).toBe('2627'); // literal number preserved!
    expect(normalizeInvoiceNumber('INV/26-27/0042').numericTail).toBe('42');
    const once = normalizeInvoiceNumber('FY26-27/00099').normalized;
    expect(normalizeInvoiceNumber(once).normalized).toBe(once); // idempotent
  });
});

describe('GSTR-2B parser & 3-pass reconciliation (T05)', () => {
  it('parses GSTR-2B JSON with B2B and CDNR sections', () => {
    const parsed = parseGstr2bJson({
      gstin: '27AAPFU0939F1ZV',
      rtnprd: '052026',
      gendt: '14-06-2026',
      data: {
        docdata: {
          b2b: [
            {
              ctin: '27AABCK1111B1Z5',
              trdnm: 'Kaveri Plastics',
              inv: [
                { inum: '0042', idt: '10-05-2026', txval: 1000, cgst: 90, sgst: 90, val: 1180, itcavl: 'Y' },
              ],
            },
          ],
          cdnr: [
            {
              ctin: '27AABCK1111B1Z5',
              trdnm: 'Kaveri Plastics',
              nt: [
                { ntty: 'C', ntnum: 'CN-01', ntdt: '12-05-2026', txval: 100, cgst: 9, sgst: 9, val: 118, itcavl: 'Y' },
              ],
            },
          ],
        },
      },
    });
    expect(parsed.docs).toHaveLength(2);
    expect(parsed.docs[0]?.docType).toBe('INV');
    expect(parsed.docs[1]?.docType).toBe('CRN');
  });

  it('keeps strict supplier/docType scoping, detects tax-head mismatch, duplicates & IMS CN restrictions', () => {
    const books = [
      mkDoc({ id: 'B1', docNumber: 'INV/26-27/0001' }), // matches exact
      mkDoc({ id: 'B2', docNumber: 'INV/26-27/0042' }), // matches normalized P2
      mkDoc({
        id: 'B3',
        docNumber: 'INV-HEAD',
        amounts: { taxableValue: 100_000, igst: 0, cgst: 9_000, sgst: 9_000, cess: 0, totalTax: 18_000, invoiceValue: 118_000 },
      }),
      mkDoc({ id: 'B4', docNumber: 'INV-ONLY-BOOKS' }), // missing in portal
      mkDoc({ id: 'B5', docNumber: 'DUP-1' }),
      mkDoc({ id: 'B6', docNumber: 'DUP-1' }),
      mkDoc({ id: 'B7', docType: 'CRN', docNumber: 'SAME-NO' }), // must NOT match INV SAME-NO
    ];

    const portal = [
      mkDoc({ id: 'P1', source: 'GSTR2B', docNumber: 'INV/26-27/0001' }),
      mkDoc({ id: 'P2', source: 'GSTR2B', docNumber: 'INV-42' }),
      mkDoc({
        id: 'P3',
        source: 'GSTR2B',
        docNumber: 'INV-HEAD',
        amounts: { taxableValue: 100_000, igst: 18_000, cgst: 0, sgst: 0, cess: 0, totalTax: 18_000, invoiceValue: 118_000 },
      }),
      mkDoc({ id: 'P4', source: 'GSTR2B', docNumber: 'INV-ONLY-PORTAL' }), // missing in books -> deemed accept warning
      mkDoc({
        id: 'P5',
        source: 'GSTR2B',
        docType: 'CRN',
        docNumber: 'CN-REJ',
        priorOriginalRejected: true,
      }),
      mkDoc({ id: 'P6', source: 'GSTR2B', docType: 'INV', docNumber: 'SAME-NO' }),
    ];

    const res = reconcileInwardDocs(books, portal, {
      amountTolerancePaisa: 100,
      dateToleranceDays: 3,
      ignoreLeadingZeros: true,
      stripFinancialYearPrefix: true,
    });

    const buckets = res.summary.bucketCounts;
    expect(buckets.MATCHED).toBe(1);
    expect(buckets.MATCHED_TOLERANCE).toBe(1);
    expect(buckets.TAX_HEAD_MISMATCH).toBe(1);
    expect(buckets.MISSING_IN_PORTAL).toBe(2); // B4 + B7 CRN
    expect(buckets.MISSING_IN_BOOKS).toBe(3); // P4 + P5 + P6 INV
    expect(buckets.AMBIGUOUS_OR_DUPLICATE).toBe(2); // B5 + B6

    // Conservation invariant!
    const totalPlaced = Object.values(buckets).reduce((a, b) => a + b, 0);
    // Matched pairs consume 1 book + 1 portal; unmatched/dup consume 1 each
    const matchedPairs =
      buckets.MATCHED + buckets.MATCHED_TOLERANCE + buckets.VALUE_MISMATCH + buckets.TAX_HEAD_MISMATCH;
    expect(totalPlaced + matchedPairs).toBe(books.length + portal.length);

    // Blocked pending on already-rejected credit note
    const cnPair = res.pairs.find((p) => p.portalDoc?.id === 'P5');
    expect(cnPair?.suggestedImsAction).toBe('R');
    expect(cnPair?.findings.some((f) => f.ruleId === 'TKT-IMS-002')).toBe(true);
  });

  it('reconciles 10,000 books + 10,000 portal docs under 2.5s', () => {
    const books: CanonicalInwardDoc[] = [];
    const portal: CanonicalInwardDoc[] = [];
    for (let i = 0; i < 10_000; i++) {
      const gstin = `27AABCK${String(i % 200).padStart(4, '0')}B1Z5`;
      books.push(mkDoc({ id: `B-${i}`, supplierGstin: gstin, docNumber: `INV/26-27/${String(i).padStart(5, '0')}` }));
      portal.push(mkDoc({ id: `P-${i}`, source: 'GSTR2B', supplierGstin: gstin, docNumber: `INV-${i}` }));
    }
    const t0 = performance.now();
    const res = reconcileInwardDocs(books, portal, {
      amountTolerancePaisa: 100,
      dateToleranceDays: 3,
      ignoreLeadingZeros: true,
      stripFinancialYearPrefix: true,
    });
    const elapsed = performance.now() - t0;
    expect(res.summary.bucketCounts.MATCHED_TOLERANCE).toBe(10_000);
    expect(elapsed).toBeLessThan(2500);
  });
});

describe('180-day ITC, Sec 43B(h) & MSMED Sec 16 (T06, T11)', () => {
  it('flags 180-day ITC approaching/overdue and Sec 43B(h) March 31 disallowance', () => {
    const rows: PayableRecord[] = [
      {
        rowIndex: 0,
        sourceRowNumber: 2,
        supplierName: 'Old Unpaid Co',
        supplierGstin: null,
        invoiceNumber: 'B-1',
        invoiceDate: '2026-01-15',
        acceptanceDate: '2026-01-15',
        agreedDueDays: 45,
        hasWrittenAgreement: true,
        paidDate: null,
        amountUnpaid: 500_000,
        itcClaimed: 90_000,
        udyamClass: 'MICRO',
      },
      {
        rowIndex: 1,
        sourceRowNumber: 3,
        supplierName: 'Medium Supplier',
        supplierGstin: null,
        invoiceNumber: 'B-2',
        invoiceDate: '2026-02-01',
        acceptanceDate: '2026-02-01',
        agreedDueDays: 45,
        hasWrittenAgreement: true,
        paidDate: null,
        amountUnpaid: 200_000,
        itcClaimed: 36_000,
        udyamClass: 'MEDIUM',
      },
    ];
    const res = evaluatePayableAging(rows, '2026-07-20'); // 186 days after Jan 15
    expect(res[0]?.itc180Status).toBe('OVERDUE_REVERSAL_DUE');
    expect(res[0]?.sec43bhStatus).toBe('DISALLOWED_MAR31');
    expect(res[1]?.sec43bhStatus).toBe('NOT_APPLICABLE');
    expect(res[1]?.itc180Status).toBe('APPROACHING'); // 169 days
  });

  it('computes MSMED Sec 16 monthly-rest compounding at 6.25% RBI Bank Rate (18.75% p.a.)', () => {
    const res = computeMsmedSec16Interest({
      principalPaisa: 10_000_000, // ₹1,00,000.00
      acceptanceDate: '2026-01-01',
      hasWrittenAgreement: false, // 15 days -> due Jan 16, appointed Jan 17
      endDate: '2026-04-30',
      rbiBankRateBps: 625,
    });
    expect(res.dueDate).toBe('2026-01-16');
    expect(res.appointedDay).toBe('2026-01-17');
    expect(res.annualRateBps).toBe(1875);
    expect(res.schedule).toHaveLength(4);
    expect(res.totalInterestPaisa).toBeGreaterThan(500_000); // > ₹5,000
    expect(res.totalPayablePaisa).toBe(10_000_000 + res.totalInterestPaisa);
  });
});

describe('safe filename sanitizer (T08 ZIP-slip defense)', () => {
  it('blocks traversal, reserved names, and deduplicates', () => {
    expect(sanitizeFilename('../../etc/passwd')).toBe('etc_passwd.pdf');
    expect(sanitizeFilename('CON')).toBe('document.pdf');
    expect(sanitizeFilename('INV/26-27/001')).toBe('INV_26-27_001.pdf');
    const used = new Set<string>();
    expect(deduplicateFilename('INV.pdf', used)).toBe('INV.pdf');
    expect(deduplicateFilename('INV.pdf', used)).toBe('INV_2.pdf');
  });
});
