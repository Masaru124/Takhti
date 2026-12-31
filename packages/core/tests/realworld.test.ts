import { describe, expect, it } from 'vitest';
import {
  SALES_COLUMN_SPECS,
  autoMapColumns,
  detectHeaderRow,
  parseGstr2bJson,
  reconcileInwardDocs,
  resolveStateCode,
} from '../src/index.js';

describe('real-world export fixtures', () => {
  it('auto-maps real Zoho Books CSV headers (FajarSynergyTech fixture shape)', () => {
    const rows = [
      ['Invoice Number', 'Invoice Date', 'Customer Type', 'Place of Supply', 'HSN/SAC', 'Taxable Value INR', 'CGST INR', 'SGST INR', 'IGST INR', 'Invoice Total INR'],
      ['INV-2026-0001', '2026-12-01', 'B2CS', '29-Karnataka', '999311', '3000.00', '270.00', '270.00', '0.00', '3540.00'],
      ['INV-2026-0002', '2026-12-05', 'B2B', '27-Maharashtra', '999293', '10000.00', '0.00', '0.00', '1800.00', '11800.00'],
      ['INV-2026-0002', '2026-12-05', 'B2B', '27-Maharashtra', '4901', '2500.00', '0.00', '0.00', '0.00', '2500.00'],
      ['CN-2026-0001', '2026-12-12', 'CDNR', '29-Karnataka', '999311', '-1000.00', '-90.00', '-90.00', '0.00', '-1180.00'],
    ];
    const detected = detectHeaderRow(rows);
    expect(detected.headerRowIndex).toBe(0);
    const map = autoMapColumns(detected.headers, SALES_COLUMN_SPECS);
    expect(map.invoiceNumber).toBe('Invoice Number');
    expect(map.supplyType).toBe('Customer Type');
    expect(map.taxableValue).toBe('Taxable Value INR');
    expect(map.cgst).toBe('CGST INR');
    expect(map.sgst).toBe('SGST INR');
    expect(map.igst).toBe('IGST INR');
    expect(map.invoiceValue).toBe('Invoice Total INR');
    expect(resolveStateCode('29-Karnataka')).toBe('29');
    expect(resolveStateCode('27-Maharashtra')).toBe('27');
  });

  it('parses GSTR-2B JSON with nested items[].itm_det totals and b2ba/cdnra', () => {
    const parsed = parseGstr2bJson({
      gstin: '27AAPFU0939F1ZV',
      rtnprd: '112026',
      gendt: '14-12-2026',
      data: {
        docdata: {
          b2b: [
            {
              ctin: '29AACCD2222C1Z5',
              trdnm: 'Deccan Nested Co',
              inv: [
                {
                  inum: 'DN-77',
                  idt: '12-11-2026',
                  itcavl: 'Y',
                  items: [
                    { itm_det: { txval: 1000, iamt: 180, camt: 0, samt: 0, csamt: 0 } },
                    { itm_det: { txval: 500, iamt: 90, camt: 0, samt: 0, csamt: 0 } },
                  ],
                },
              ],
            },
          ],
          b2ba: [
            {
              ctin: '27AABCK1111B1Z5',
              trdnm: 'Kaveri Amended',
              inv: [{ inum: 'KP-12A', idt: '15-11-2026', txval: 2000, cgst: 180, sgst: 180, val: 2360, itcavl: 'Y' }],
            },
          ],
        },
      },
    });
    expect(parsed.docs).toHaveLength(2);
    expect(parsed.docs[0]?.amounts.taxableValue).toBe(150_000);
    expect(parsed.docs[0]?.amounts.igst).toBe(27_000);
    expect(parsed.docs[0]?.amounts.invoiceValue).toBe(177_000);
    expect(parsed.docs[1]?.isAmendment).toBe(true);

    // Reconcile against matching book doc
    const rec = reconcileInwardDocs(
      [
        {
          id: 'B1',
          source: 'BOOKS',
          supplierGstin: '29AACCD2222C1Z5',
          supplierName: 'Deccan Nested Co',
          docType: 'INV',
          docNumber: 'DN/26-27/0077',
          normalizedDocNumber: '',
          docDate: '2026-11-12',
          reverseCharge: false,
          itcAvailable: 'Y',
          amounts: { taxableValue: 150_000, igst: 27_000, cgst: 0, sgst: 0, cess: 0, totalTax: 27_000, invoiceValue: 177_000 },
        },
      ],
      parsed.docs,
      { amountTolerancePaisa: 100, dateToleranceDays: 3, ignoreLeadingZeros: true, stripFinancialYearPrefix: true },
    );
    expect(rec.summary.bucketCounts.MATCHED_TOLERANCE).toBe(1);
    expect(rec.summary.bucketCounts.MISSING_IN_BOOKS).toBe(1);
  });
});
