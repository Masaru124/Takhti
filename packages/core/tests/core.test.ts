import { describe, expect, it } from 'vitest';
import {
  buildSafeCsv,
  computeGstinChecksum,
  detectHeaderRow,
  autoMapColumns,
  SALES_COLUMN_SPECS,
  formatInr,
  getFinancialYearStartYear,
  inspectGstin,
  inspectGstinBatch,
  isDateInFinancialYear,
  lintSalesRegister,
  neutralizeSpreadsheetCell,
  paisaToIndianWords,
  parseIndianDate,
  parseRupeesToPaisa,
  penaltyStatuteNoteForFY,
  splitCgstSgst,
  computeTaxPaisa,
  type SalesInvoiceRecord,
} from '../src/index.js';

function makeValidGstin(first14: string): string {
  return `${first14}${computeGstinChecksum(first14)}`;
}

function makeInvoice(overrides: Partial<SalesInvoiceRecord> = {}): SalesInvoiceRecord {
  const taxable = 100_000; // ₹1,000.00
  const cgst = 9_000;
  const sgst = 9_000;
  return {
    rowIndex: 0,
    sourceRowNumber: 2,
    invoiceNumber: 'INV/26-27/001',
    invoiceDate: '2026-06-15',
    docType: 'INV',
    supplyType: 'B2B',
    supplierGstin: makeValidGstin('27AAAAA0000A1Z'),
    supplierStateCode: '27',
    recipientGstin: makeValidGstin('27BBBBB1111B1Z'),
    recipientName: 'Acme Traders',
    recipientAddress: 'Mumbai, MH',
    placeOfSupplyStateCode: '27',
    reverseCharge: false,
    hsnOrSac: '9983',
    description: 'Consulting Services',
    quantity: 1,
    uqc: 'NOS',
    rateBps: 1800,
    amounts: {
      taxableValue: taxable,
      igst: 0,
      cgst,
      sgst,
      cess: 0,
      totalTax: cgst + sgst,
      invoiceValue: taxable + cgst + sgst,
    },
    irnPresent: null,
    ...overrides,
  };
}

describe('money & rounding primitives', () => {
  it('parses Indian comma format, symbols, accounting parens, and half-up rounding', () => {
    expect(parseRupeesToPaisa('1,25,000.50')).toEqual({ paisa: 12_500_050, hadPrecisionLoss: false });
    expect(parseRupeesToPaisa('₹ 100.005')).toEqual({ paisa: 10_001, hadPrecisionLoss: true });
    expect(parseRupeesToPaisa('(500.00)')).toEqual({ paisa: -50_000, hadPrecisionLoss: false });
    expect(parseRupeesToPaisa('Rs. 42.5')).toEqual({ paisa: 4_250, hadPrecisionLoss: false });
    expect(parseRupeesToPaisa('NIL')).toEqual({ paisa: null, hadPrecisionLoss: false });
    expect(parseRupeesToPaisa('abc').error).toBeTruthy();
  });

  it('computes exact GST split for odd paisa without float drift', () => {
    const totalTax = computeTaxPaisa(10_005, 1800); // 18% of ₹100.05 = 1800.9 -> 1801 paisa
    expect(totalTax).toBe(1801);
    const { cgst, sgst } = splitCgstSgst(totalTax);
    expect(cgst + sgst).toBe(totalTax);
    expect(Math.abs(cgst - sgst)).toBeLessThanOrEqual(1);
  });

  it('formats INR & Indian words accurately', () => {
    expect(formatInr(12_500_050)).toBe('₹1,25,000.50');
    expect(formatInr(-500)).toBe('-₹5.00');
    expect(paisaToIndianWords(12_500_050)).toBe(
      'Rupees One Lakh Twenty Five Thousand and Fifty Paise Only',
    );
  });
});

describe('date parsing & FY boundaries', () => {
  it('parses Indian formats and rejects invalid calendar dates', () => {
    expect(parseIndianDate('2026-12-31')).toBe('2026-12-31');
    expect(parseIndianDate('15/06/2026')).toBe('2026-06-15');
    expect(parseIndianDate('05.04.26')).toBe('2026-04-05');
    expect(parseIndianDate('14-Dec-2026')).toBe('2026-12-14');
    expect(parseIndianDate('29-02-2024')).toBe('2024-02-29'); // valid leap
    expect(parseIndianDate('29-02-2025')).toBeNull(); // invalid non-leap
    expect(parseIndianDate(45658)).toBe('2025-01-01'); // Excel serial check
  });

  it('computes Indian FY boundaries properly', () => {
    expect(getFinancialYearStartYear('2026-03-31')).toBe(2025);
    expect(getFinancialYearStartYear('2026-04-01')).toBe(2026);
    expect(isDateInFinancialYear('2026-04-01', 2026)).toBe(true);
    expect(isDateInFinancialYear('2027-03-31', 2026)).toBe(true);
    expect(isDateInFinancialYear('2026-03-31', 2026)).toBe(false);
  });
});

describe('GSTIN Mod-36 inspector (T01)', () => {
  it('accepts valid GSTIN including special state codes 26, 38, 97, 99', () => {
    for (const code of ['26', '27', '38', '97', '99']) {
      const gstin = makeValidGstin(`${code}AAPFU0939F1Z`);
      const res = inspectGstin(gstin);
      expect(res.isValidFormat).toBe(true);
      expect(res.isValidChecksum).toBe(true);
      expect(res.findings.filter((f) => f.severity === 'error')).toHaveLength(0);
    }
    expect(inspectGstin('27AAPFU0939F1ZV').isValidChecksum).toBe(true);
  });

  it('flags discontinued state code 25 and single-char typos', () => {
    const disc = inspectGstin(makeValidGstin('25AAPFU0939F1Z'));
    expect(disc.findings.some((f) => f.ruleId === 'TKT-GSTIN-002')).toBe(true);

    const typo = inspectGstin('27AAPFU0939F1ZA');
    expect(typo.findings.some((f) => f.ruleId === 'TKT-GSTIN-004')).toBe(true);

    const short = inspectGstin('27AAPFU0939');
    expect(short.findings.some((f) => f.ruleId === 'TKT-GSTIN-001')).toBe(true);
  });

  it('detects duplicates in batch', () => {
    const valid = makeValidGstin('27AAPFU0939F1Z');
    const batch = inspectGstinBatch([valid, valid, 'BAD']);
    expect(batch.summary.duplicates).toBe(1);
    expect(batch.summary.invalid).toBe(1);
    expect(batch.rows[0]?.findings.some((f) => f.ruleId === 'TKT-GSTIN-006')).toBe(true);
  });
});

describe('Sales Register Pre-Flight Linter (T02)', () => {
  it('passes a clean B2B intra-state invoice', () => {
    const res = lintSalesRegister([makeInvoice()], {
      supplierStateCode: '27',
      turnoverTier: 'UP_TO_5CR',
      financialYearStartYear: 2026,
    });
    expect(res.summary.errorCount).toBe(0);
    expect(res.summary.warningCount).toBe(0);
    expect(res.penaltyStatuteNote).toContain('Section 74A');
  });

  it('catches PoS vs tax-head mismatch, mixed tax heads, and HSN length rules', () => {
    const badPos = makeInvoice({
      placeOfSupplyStateCode: '29', // Karnataka vs Maharashtra supplier -> needs IGST
      recipientGstin: makeValidGstin('29BBBBB1111B1Z'),
      hsnOrSac: '99', // too short
    });
    const res = lintSalesRegister([badPos], {
      supplierStateCode: '27',
      turnoverTier: 'UP_TO_5CR',
      financialYearStartYear: 2026,
    });
    expect(res.findings.some((f) => f.ruleId === 'TKT-POS-001')).toBe(true);
    expect(res.findings.some((f) => f.ruleId === 'TKT-HSN-001')).toBe(true);

    // Export needs 8-digit HSN
    const exp = makeInvoice({
      supplyType: 'EXPORT',
      recipientGstin: null,
      placeOfSupplyStateCode: '97',
      hsnOrSac: '847130',
      amounts: {
        taxableValue: 100_000,
        igst: 18_000,
        cgst: 0,
        sgst: 0,
        cess: 0,
        totalTax: 18_000,
        invoiceValue: 118_000,
      },
    });
    const expRes = lintSalesRegister([exp], {
      supplierStateCode: '27',
      turnoverTier: 'UP_TO_5CR',
      financialYearStartYear: 2026,
    });
    expect(expRes.findings.some((f) => f.ruleId === 'TKT-HSN-001')).toBe(true);
  });

  it('respects line-item mode and catches serial gaps in single-row mode', () => {
    const r1 = makeInvoice({ rowIndex: 0, sourceRowNumber: 2, invoiceNumber: 'INV-101' });
    const r2 = makeInvoice({ rowIndex: 1, sourceRowNumber: 3, invoiceNumber: 'INV-101' });
    const r3 = makeInvoice({ rowIndex: 2, sourceRowNumber: 4, invoiceNumber: 'INV-103' });

    const single = lintSalesRegister([r1, r2, r3], {
      supplierStateCode: '27',
      turnoverTier: 'UP_TO_5CR',
      financialYearStartYear: 2026,
      lineItemMode: false,
    });
    expect(single.findings.some((f) => f.ruleId === 'TKT-INV-003')).toBe(true);
    expect(single.findings.some((f) => f.ruleId === 'TKT-INV-004')).toBe(true);

    const multi = lintSalesRegister([r1, r2, r3], {
      supplierStateCode: '27',
      turnoverTier: 'UP_TO_5CR',
      financialYearStartYear: 2026,
      lineItemMode: true,
    });
    expect(multi.findings.some((f) => f.ruleId === 'TKT-INV-003')).toBe(false);
  });

  it('flags B2C >= 50k missing address and selects FY-appropriate statute copy', () => {
    const b2c = makeInvoice({
      supplyType: 'B2C',
      recipientGstin: null,
      recipientAddress: '',
      amounts: {
        taxableValue: 5_000_000,
        igst: 0,
        cgst: 450_000,
        sgst: 450_000,
        cess: 0,
        totalTax: 900_000,
        invoiceValue: 5_900_000,
      },
    });
    const res = lintSalesRegister([b2c], {
      supplierStateCode: '27',
      turnoverTier: 'UP_TO_5CR',
      financialYearStartYear: 2023,
    });
    expect(res.findings.some((f) => f.ruleId === 'TKT-INV-006')).toBe(true);
    expect(penaltyStatuteNoteForFY(2023)).toContain('Section 73');
    expect(penaltyStatuteNoteForFY(2024)).toContain('Section 74A');
  });
});

describe('header detection & formula-injection export defense', () => {
  it('skips Tally title rows and maps common GST columns', () => {
    const rawRows = [
      ['ABC Traders Pvt Ltd'],
      ['Sales Register — Apr 2026 to Jun 2026'],
      [],
      ['Vch No.', 'Date', 'Party Name', 'GSTIN/UIN', 'Place of Supply', 'Taxable Value', 'CGST', 'SGST', 'Total Invoice Value'],
      ['INV/01', '01-04-2026', 'Beta Co', '27AAPFU0939F1ZV', '27', '1000', '90', '90', '1180'],
    ];
    const detected = detectHeaderRow(rawRows);
    expect(detected.headerRowIndex).toBe(3);
    expect(detected.dataRows).toHaveLength(1);
    const map = autoMapColumns(detected.headers, SALES_COLUMN_SPECS);
    expect(map.invoiceNumber).toBe('Vch No.');
    expect(map.recipientGstin).toBe('GSTIN/UIN');
    expect(map.taxableValue).toBe('Taxable Value');
    expect(map.invoiceValue).toBe('Total Invoice Value');
  });

  it('neutralizes leading formula-injection characters (TKT-SEC-001)', () => {
    expect(neutralizeSpreadsheetCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(neutralizeSpreadsheetCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(neutralizeSpreadsheetCell('@evil')).toBe("'@evil");
    expect(neutralizeSpreadsheetCell('-1+1')).toBe("'-1+1");
    expect(neutralizeSpreadsheetCell('Normal Party')).toBe('Normal Party');

    const csv = buildSafeCsv(['Party'], [['=HYPERLINK("http://evil")']]);
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
  });
});
