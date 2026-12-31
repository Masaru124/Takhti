import { DEFAULT_AMOUNT_TOLERANCE_PAISA, B2C_ADDRESS_THRESHOLD_PAISA } from '../constants/meta.js';
import { matchRcmWatchlist } from '../constants/rcm.js';
import { penaltyStatuteNoteForFY } from '../constants/rules.js';
import { GST_STATE_CODES, resolveStateCode } from '../constants/states.js';
import { isDateInFinancialYear } from '../parsers/dates.js';
import { computeTaxPaisa, formatInr, roundHalfUpDiv } from '../money.js';
import type {
  Finding,
  SalesInvoiceRecord,
  SalesLintOptions,
  SalesLintResult,
} from '../types.js';
import { inspectGstin, normalizeGstin } from './gstin.js';

const SERIAL_ALLOWED_CHARS = /^[A-Za-z0-9/-]+$/;

function parseSeriesPrefixAndNumber(invNo: string): { prefix: string; num: number } | null {
  const m = /^(.*?)(\d+)$/.exec(invNo.trim());
  if (!m?.[2]) return null;
  const num = Number(m[2]);
  if (!Number.isSafeInteger(num)) return null;
  return { prefix: (m[1] ?? '').toUpperCase(), num };
}

/**
 * Deterministic Sales Register Pre-Flight Linter (T02).
 * Enforces Rule 46 basics, HSN digit length, PoS vs tax head, duplicate/gap serials, and tax math.
 */
export function lintSalesRegister(
  records: SalesInvoiceRecord[],
  options: SalesLintOptions,
): SalesLintResult {
  const tolerance = options.amountTolerancePaisa ?? DEFAULT_AMOUNT_TOLERANCE_PAISA;
  const findings: Finding[] = [];
  const findingsByRow: Record<number, Finding[]> = {};

  const pushFinding = (f: Finding) => {
    findings.push(f);
    if (f.rowIndex >= 0) {
      const list = findingsByRow[f.rowIndex] ?? [];
      list.push(f);
      findingsByRow[f.rowIndex] = list;
    }
  };

  const defaultSupplierState =
    resolveStateCode(options.supplierStateCode) ??
    (options.supplierGstin ? normalizeGstin(options.supplierGstin).slice(0, 2) : null);

  const seenInvoices = new Map<string, number[]>();
  const seriesNumbers = new Map<string, Set<number>>();
  const uniqueInvoiceKeys = new Set<string>();

  let totalTaxablePaisa = 0;
  let totalIgstPaisa = 0;
  let totalCgstPaisa = 0;
  let totalSgstPaisa = 0;
  let totalCessPaisa = 0;
  let totalInvoiceValuePaisa = 0;

  for (const rec of records) {
    const rowNum = rec.sourceRowNumber;
    const rawSerial = rec.invoiceNumber.trim();
    const upperSerial = rawSerial.toUpperCase();
    const docKey = `${rec.docType}:${upperSerial}`;
    uniqueInvoiceKeys.add(docKey);

    totalTaxablePaisa += rec.amounts.taxableValue;
    totalIgstPaisa += rec.amounts.igst;
    totalCgstPaisa += rec.amounts.cgst;
    totalSgstPaisa += rec.amounts.sgst;
    totalCessPaisa += rec.amounts.cess;
    totalInvoiceValuePaisa += rec.amounts.invoiceValue;

    // TKT-INV-001: Blank or > 16 chars
    if (!rawSerial || rawSerial.length > 16) {
      pushFinding({
        ruleId: 'TKT-INV-001',
        severity: 'error',
        rowIndex: rec.rowIndex,
        sourceRowNumber: rowNum,
        field: 'invoiceNumber',
        message: !rawSerial
          ? 'Invoice serial number is blank.'
          : `Invoice serial "${rawSerial}" is ${rawSerial.length} characters (max 16).`,
        suggestion: 'Keep invoice serials consecutive and at most 16 characters per FY.',
        citation: 'CGST Rule 46(b)',
        value: rawSerial,
      });
    } else if (!SERIAL_ALLOWED_CHARS.test(rawSerial)) {
      // TKT-INV-002: Allowed charset only
      pushFinding({
        ruleId: 'TKT-INV-002',
        severity: 'error',
        rowIndex: rec.rowIndex,
        sourceRowNumber: rowNum,
        field: 'invoiceNumber',
        message: `Invoice serial "${rawSerial}" contains disallowed characters.`,
        suggestion: 'Use only letters, digits, hyphens (-), and slashes (/). Avoid spaces or symbols.',
        citation: 'CGST Rule 46(b)',
        value: rawSerial,
      });
    }

    // Track duplicates (ignore when lineItemMode is enabled)
    if (rawSerial) {
      const list = seenInvoices.get(docKey) ?? [];
      list.push(rowNum);
      seenInvoices.set(docKey, list);

      if (rec.docType === 'INV') {
        const series = parseSeriesPrefixAndNumber(rawSerial);
        if (series) {
          const set = seriesNumbers.get(series.prefix) ?? new Set<number>();
          set.add(series.num);
          seriesNumbers.set(series.prefix, set);
        }
      }
    }

    // TKT-INV-005: Date valid & inside selected FY
    if (!rec.invoiceDate) {
      pushFinding({
        ruleId: 'TKT-INV-005',
        severity: 'error',
        rowIndex: rec.rowIndex,
        sourceRowNumber: rowNum,
        field: 'invoiceDate',
        message: 'Invoice date is missing or could not be parsed.',
        suggestion: 'Use DD-MM-YYYY or YYYY-MM-DD format.',
        citation: 'CGST Rule 46(c)',
      });
    } else if (!isDateInFinancialYear(rec.invoiceDate, options.financialYearStartYear)) {
      const fyLabel = `FY ${options.financialYearStartYear}-${String((options.financialYearStartYear + 1) % 100).padStart(2, '0')}`;
      pushFinding({
        ruleId: 'TKT-INV-005',
        severity: 'error',
        rowIndex: rec.rowIndex,
        sourceRowNumber: rowNum,
        field: 'invoiceDate',
        message: `Date ${rec.invoiceDate} falls outside selected ${fyLabel}.`,
        suggestion: 'Check whether this row belongs to a different financial year or has a swapped month/day.',
        citation: 'CGST Rule 46(c)',
        value: rec.invoiceDate,
      });
    }

    // Recipient GSTIN validation (when present)
    const cleanRecGstin = rec.recipientGstin ? normalizeGstin(rec.recipientGstin) : '';
    const isB2B = rec.supplyType === 'B2B' || (cleanRecGstin.length > 0 && rec.supplyType !== 'EXPORT' && rec.supplyType !== 'SEZ');
    if (cleanRecGstin) {
      const gstinRes = inspectGstin(cleanRecGstin, rec.rowIndex, rowNum);
      for (const gf of gstinRes.findings) {
        if (gf.severity !== 'info' || gf.ruleId === 'TKT-GSTIN-005') {
          pushFinding({ ...gf, field: 'recipientGstin' });
        }
      }
    }

    // TKT-INV-006: B2C >= ₹50,000 missing recipient details
    if (
      !isB2B &&
      rec.supplyType !== 'EXPORT' &&
      rec.amounts.invoiceValue >= B2C_ADDRESS_THRESHOLD_PAISA &&
      (!rec.recipientName?.trim() || !rec.recipientAddress?.trim() || !rec.placeOfSupplyStateCode)
    ) {
      pushFinding({
        ruleId: 'TKT-INV-006',
        severity: 'warning',
        rowIndex: rec.rowIndex,
        sourceRowNumber: rowNum,
        field: 'recipientAddress',
        message: 'Unregistered B2C invoice ≥ ₹50,000 is missing recipient name, address, or state code.',
        suggestion: 'Rule 46(e) requires recipient name, address, delivery address, and state code for B2C invoices ≥ ₹50,000.',
        citation: 'CGST Rule 46(e)',
      });
    }

    // TKT-INV-007: Missing supporting Rule 46 fields (description, quantity/UQC for goods, RCM flag)
    const missingSupporting: string[] = [];
    if (!rec.description?.trim()) missingSupporting.push('description');
    if (rec.supplyType !== 'UNKNOWN' && rec.reverseCharge === null) missingSupporting.push('reverse charge (RCM) flag');
    if (rec.hsnOrSac && !rec.hsnOrSac.trim().startsWith('99') && (rec.quantity === null || !rec.uqc?.trim())) {
      missingSupporting.push('quantity/UQC for goods');
    }
    if (missingSupporting.length > 0) {
      pushFinding({
        ruleId: 'TKT-INV-007',
        severity: 'warning',
        rowIndex: rec.rowIndex,
        sourceRowNumber: rowNum,
        field: 'description',
        message: `Missing supporting Rule 46 field(s): ${missingSupporting.join(', ')}.`,
        suggestion: 'Include description, RCM Yes/No indicator, and quantity/UQC for goods invoices.',
        citation: 'CGST Rule 46',
      });
    }

    // TKT-INV-008: E-invoice IRN indicator for AATO > ₹5 Cr B2B
    if (options.turnoverTier === 'ABOVE_5CR' && isB2B && rec.irnPresent === false) {
      pushFinding({
        ruleId: 'TKT-INV-008',
        severity: 'info',
        rowIndex: rec.rowIndex,
        sourceRowNumber: rowNum,
        field: 'irn',
        message: 'Turnover > ₹5 Cr selected and no IRN is indicated on this B2B invoice.',
        suggestion: 'Confirm whether e-invoicing applies and verify IRN/QR before dispatch.',
        citation: 'CGST Rule 48(4) e-invoicing mandate',
      });
    }

    // Tax-head checks (TKT-POS-001, 002, 003)
    const { igst, cgst, sgst, cess, taxableValue, totalTax, invoiceValue } = rec.amounts;
    const hasIgst = Math.abs(igst) > 0;
    const hasCgstSgst = Math.abs(cgst) > 0 || Math.abs(sgst) > 0;

    if (hasIgst && hasCgstSgst) {
      pushFinding({
        ruleId: 'TKT-POS-002',
        severity: 'error',
        rowIndex: rec.rowIndex,
        sourceRowNumber: rowNum,
        field: 'igst',
        message: 'Both IGST and CGST/SGST are charged on the same row.',
        suggestion: 'A single supply is either inter-state (IGST) or intra-state (CGST + SGST), never both.',
        citation: 'Invalid tax head combination',
      });
    }

    if (Math.abs(cgst - sgst) > 1) {
      pushFinding({
        ruleId: 'TKT-POS-003',
        severity: 'warning',
        rowIndex: rec.rowIndex,
        sourceRowNumber: rowNum,
        field: 'cgst',
        message: `CGST (${formatInr(cgst)}) and SGST (${formatInr(sgst)}) are unequal.`,
        suggestion: 'Intra-state GST splits 50/50 between CGST and SGST/UTGST (max ₹0.01 rounding).',
        citation: 'CGST/SGST must split 50/50',
      });
    }

    const supplierState = resolveStateCode(rec.supplierStateCode) ?? defaultSupplierState;
    const posState =
      resolveStateCode(rec.placeOfSupplyStateCode) ??
      (cleanRecGstin.length >= 2 && cleanRecGstin.slice(0, 2) in GST_STATE_CODES
        ? cleanRecGstin.slice(0, 2)
        : null);

    if (supplierState && posState && !hasIgst !== !hasCgstSgst && rec.docType !== 'BOS') {
      const expectsInterState =
        rec.supplyType === 'EXPORT' || rec.supplyType === 'SEZ' || supplierState !== posState;
      if (expectsInterState && hasCgstSgst && !hasIgst) {
        pushFinding({
          ruleId: 'TKT-POS-001',
          severity: 'error',
          rowIndex: rec.rowIndex,
          sourceRowNumber: rowNum,
          field: 'placeOfSupply',
          message: `Inter-state supply (${supplierState} → ${posState}${rec.supplyType === 'SEZ' ? ' / SEZ' : rec.supplyType === 'EXPORT' ? ' / Export' : ''}) charged CGST/SGST instead of IGST.`,
          suggestion:
            'Switch tax head to IGST before issuing. If already paid under the wrong head, Section 77 CGST / Section 19 IGST allows interest-free correction and a 2-year refund claim.',
          citation: 'Sec 7/8 IGST Act; Sec 77 CGST / Sec 19 IGST relief',
        });
      } else if (!expectsInterState && hasIgst && !hasCgstSgst) {
        pushFinding({
          ruleId: 'TKT-POS-001',
          severity: 'error',
          rowIndex: rec.rowIndex,
          sourceRowNumber: rowNum,
          field: 'placeOfSupply',
          message: `Intra-state supply (${supplierState} → ${posState}) charged IGST instead of CGST + SGST.`,
          suggestion:
            'Switch tax head to CGST + SGST before issuing. If already paid under the wrong head, Section 77 CGST / Section 19 IGST allows interest-free correction and a 2-year refund claim.',
          citation: 'Sec 7/8 IGST Act; Sec 77 CGST / Sec 19 IGST relief',
        });
      }
    }

    // TKT-HSN-001: HSN/SAC digit length
    const hsnDigits = (rec.hsnOrSac ?? '').replace(/\D/g, '');
    let requiredHsnDigits = 0;
    if (rec.supplyType === 'EXPORT') {
      requiredHsnDigits = 8;
    } else if (options.turnoverTier === 'ABOVE_5CR') {
      requiredHsnDigits = 6;
    } else if (isB2B) {
      requiredHsnDigits = 4;
    }

    if (requiredHsnDigits > 0 && hsnDigits.length < requiredHsnDigits) {
      pushFinding({
        ruleId: 'TKT-HSN-001',
        severity: 'error',
        rowIndex: rec.rowIndex,
        sourceRowNumber: rowNum,
        field: 'hsnOrSac',
        message:
          hsnDigits.length === 0
            ? `HSN/SAC is missing (requires at least ${requiredHsnDigits} digits).`
            : `HSN/SAC "${rec.hsnOrSac}" has ${hsnDigits.length} digits (requires at least ${requiredHsnDigits} for ${rec.supplyType === 'EXPORT' ? 'exports' : options.turnoverTier === 'ABOVE_5CR' ? 'AATO > ₹5 Cr' : 'B2B ≤ ₹5 Cr'}).`,
        suggestion: `Provide at least a ${requiredHsnDigits}-digit HSN/SAC code matching GSTR-1 Table 12.`,
        citation: 'Notification 78/2020-CT & Rule 46(g)',
        value: rec.hsnOrSac ?? '',
      });
    }

    // TKT-BOS-001 / TKT-BOS-002: Bill of Supply vs Tax Invoice checks
    if (rec.docType === 'BOS' && Math.abs(totalTax) > 0) {
      pushFinding({
        ruleId: 'TKT-BOS-001',
        severity: 'error',
        rowIndex: rec.rowIndex,
        sourceRowNumber: rowNum,
        field: 'docType',
        message: `Bill of Supply (BOS) charges ${formatInr(totalTax)} GST — a Bill of Supply cannot collect tax.`,
        suggestion: 'Change Document Type to Tax Invoice (INV) or remove GST amounts if exempt/composition.',
        citation: 'CGST Act Sec 31(3)(c)',
      });
    } else if (
      rec.docType === 'INV' &&
      taxableValue > 0 &&
      totalTax === 0 &&
      rec.supplyType !== 'EXPORT' &&
      rec.reverseCharge !== true
    ) {
      pushFinding({
        ruleId: 'TKT-BOS-002',
        severity: 'warning',
        rowIndex: rec.rowIndex,
        sourceRowNumber: rowNum,
        field: 'docType',
        message: `Tax Invoice "${rawSerial}" has ₹0.00 GST on ${formatInr(taxableValue)} taxable value.`,
        suggestion: 'Verify whether this supply is exempt (use Bill of Supply), LUT export, or Reverse Charge (RCM).',
        citation: 'CGST Rule 46 / Rule 49',
      });
    }

    // TKT-RCM-001 / TKT-RCM-002: Reverse Charge heuristics
    if (rec.reverseCharge === true && Math.abs(totalTax) > 0) {
      pushFinding({
        ruleId: 'TKT-RCM-001',
        severity: 'warning',
        rowIndex: rec.rowIndex,
        sourceRowNumber: rowNum,
        field: 'reverseCharge',
        message: `RCM is flagged Yes, but ${formatInr(totalTax)} GST appears inside the invoice tax total.`,
        suggestion: 'On RCM supplies, suppliers should not collect forward-charge GST; recipients discharge RCM via Cash Ledger (GSTR-3B Table 3.1(d)).',
        citation: 'CGST Sec 9(3)',
      });
    } else if (rec.reverseCharge !== true && totalTax === 0) {
      const rcmMatch = matchRcmWatchlist(rec.hsnOrSac, rec.supplierGstin ?? options.supplierGstin ?? null);
      if (rcmMatch) {
        pushFinding({
          ruleId: 'TKT-RCM-002',
          severity: 'info',
          rowIndex: rec.rowIndex,
          sourceRowNumber: rowNum,
          field: 'hsnOrSac',
          message: `SAC ${rec.hsnOrSac} matches RCM watch-list (${rcmMatch.label}) with ₹0 tax.`,
          suggestion: rcmMatch.exceptionNote,
          citation: 'Notification 13/2017-CT(R) as amended',
        });
      }
    }

    // TKT-TCS-001 / TKT-TCS-002 / TKT-TCS-003: TCS statutory checks
    const tcs = rec.tcsAmount ?? 0;
    if (tcs > 0) {
      if (options.ecommerceTcsMode) {
        const expectedEcoBps = rec.invoiceDate && rec.invoiceDate < '2024-07-10' ? 100 : 50;
        const expectedEcoPaisa = roundHalfUpDiv(Math.abs(taxableValue) * expectedEcoBps, 10_000);
        if (Math.abs(tcs - expectedEcoPaisa) > tolerance) {
          pushFinding({
            ruleId: 'TKT-TCS-003',
            severity: 'warning',
            rowIndex: rec.rowIndex,
            sourceRowNumber: rowNum,
            field: 'tcs',
            message: `GST Sec 52 e-commerce TCS ${formatInr(tcs)} differs from expected ${(expectedEcoBps / 100).toFixed(2)}% (${formatInr(expectedEcoPaisa)}) on net taxable value.`,
            suggestion: 'Note: GST Sec 52 rate dropped from 1% to 0.5% effective July 10, 2024 (Notification 15/2024-CT).',
            citation: 'Notification 15/2024-CT & 01/2024-IT',
          });
        }
      } else if (options.financialYearStartYear >= 2025) {
        pushFinding({
          ruleId: 'TKT-TCS-001',
          severity: 'warning',
          rowIndex: rec.rowIndex,
          sourceRowNumber: rowNum,
          field: 'tcs',
          message: `TCS of ${formatInr(tcs)} charged in FY ${options.financialYearStartYear}-${String((options.financialYearStartYear + 1) % 100).padStart(2, '0')} — Sec 206C(1H) was omitted from Apr 1, 2025.`,
          suggestion: 'Confirm this falls under a surviving TCS category (scrap, minerals, liquor, motor vehicle > ₹10L under 206C(1F), or LRS/tour under 206C(1G)).',
          citation: 'Finance Act 2025',
        });
      } else if (options.financialYearStartYear <= 2024 && taxableValue > 0) {
        const expected01 = roundHalfUpDiv(invoiceValue * 10, 10_000);
        if (Math.abs(tcs - expected01) > Math.max(tolerance, 500)) {
          pushFinding({
            ruleId: 'TKT-TCS-002',
            severity: 'info',
            rowIndex: rec.rowIndex,
            sourceRowNumber: rowNum,
            field: 'tcs',
            message: `Historical FY TCS ${formatInr(tcs)} differs from 0.1% Sec 206C(1H) estimate.`,
            suggestion: 'Verify whether this invoice belongs to another 206C category or partial buyer threshold.',
            citation: 'Income Tax Act Sec 206C(1H)',
          });
        }
      }
    }

    // TKT-TAX-001: taxable + totalTax + tcs == invoiceValue
    const computedInvoiceTotal = taxableValue + totalTax + tcs;
    if (Math.abs(computedInvoiceTotal - invoiceValue) > tolerance) {
      pushFinding({
        ruleId: 'TKT-TAX-001',
        severity: 'error',
        rowIndex: rec.rowIndex,
        sourceRowNumber: rowNum,
        field: 'invoiceValue',
        message: `Taxable + Tax (${formatInr(computedInvoiceTotal)}) differs from Invoice Value (${formatInr(invoiceValue)}) by ${formatInr(Math.abs(computedInvoiceTotal - invoiceValue))}.`,
        suggestion: 'Check for unmapped round-off, freight, discount, or cess columns.',
        citation: 'Arithmetic reconciliation check',
      });
    }

    // TKT-TAX-002: stated rate vs tax charged
    if (rec.rateBps !== null && rec.rateBps >= 0 && taxableValue !== 0) {
      const expectedTax = computeTaxPaisa(taxableValue, rec.rateBps);
      const actualGst = igst + cgst + sgst;
      if (Math.abs(expectedTax - actualGst) > tolerance) {
        pushFinding({
          ruleId: 'TKT-TAX-002',
          severity: 'warning',
          rowIndex: rec.rowIndex,
          sourceRowNumber: rowNum,
          field: 'rate',
          message: `At ${(rec.rateBps / 100).toFixed(2)}%, expected GST is ${formatInr(expectedTax)}, but found ${formatInr(actualGst)}.`,
          suggestion: 'Confirm whether this row mixes multiple GST rates or has a trade discount.',
          citation: 'Rate vs tax math check',
        });
      }
    }

    // TKT-TAX-003: negative values on INV row
    if (rec.docType === 'INV' && (taxableValue < 0 || totalTax < 0 || cess < 0)) {
      pushFinding({
        ruleId: 'TKT-TAX-003',
        severity: 'info',
        rowIndex: rec.rowIndex,
        sourceRowNumber: rowNum,
        field: 'taxableValue',
        message: 'Negative amount found on a Tax Invoice (INV) row.',
        suggestion: 'Returns or downward adjustments should normally use a Credit Note (CRN).',
        citation: 'Consider Credit Note (CRN)',
      });
    }
  }

  // TKT-INV-003: Duplicate invoice serials (only in 1-row-per-invoice mode)
  if (!options.lineItemMode) {
    const bySourceRow = new Map<number, SalesInvoiceRecord>();
    for (const rec of records) bySourceRow.set(rec.sourceRowNumber, rec);
    for (const [docKey, rows] of seenInvoices.entries()) {
      if (rows.length > 1) {
        const [, serial] = docKey.split(':');
        for (const rNum of rows) {
          const rec = bySourceRow.get(rNum);
          if (!rec) continue;
          pushFinding({
            ruleId: 'TKT-INV-003',
            severity: 'error',
            rowIndex: rec.rowIndex,
            sourceRowNumber: rNum,
            field: 'invoiceNumber',
            message: `Duplicate invoice serial "${serial}" appears ${rows.length} times (rows ${rows.join(', ')}).`,
            suggestion:
              'If this sheet has multiple line items per invoice, turn on "Multiple line items per invoice" mode.',
            citation: 'CGST Rule 46(b)',
            value: serial,
          });
        }
      }
    }
  }

  // TKT-INV-004: Sequence gaps inside each prefix series (cap warnings to avoid noisy 10k-gap spam)
  for (const [prefix, numsSet] of seriesNumbers.entries()) {
    const nums = Array.from(numsSet).sort((a, b) => a - b);
    if (nums.length < 2) continue;
    const missing: number[] = [];
    const MAX_REPORTED_GAPS = 25;
    for (let i = 1; i < nums.length; i++) {
      const prev = nums[i - 1] ?? 0;
      const curr = nums[i] ?? 0;
      if (curr - prev > 1 && curr - prev <= 500) {
        for (let n = prev + 1; n < curr && missing.length < MAX_REPORTED_GAPS; n++) {
          missing.push(n);
        }
      }
    }
    if (missing.length > 0) {
      pushFinding({
        ruleId: 'TKT-INV-004',
        severity: 'warning',
        rowIndex: -1,
        field: 'invoiceNumber',
        message: `Series "${prefix || '(numeric)'}" has ${missing.length}${missing.length >= MAX_REPORTED_GAPS ? '+' : ''} missing serial number(s): ${missing.slice(0, 10).join(', ')}${missing.length > 10 ? '...' : ''}.`,
        suggestion: 'Ensure cancelled invoices are documented for GSTR-1 Table 13 serial summary.',
        citation: 'CGST Rule 46(b) / GSTR-1 Table 13',
      });
    }
  }

  return {
    summary: {
      totalRows: records.length,
      uniqueInvoices: uniqueInvoiceKeys.size,
      errorCount: findings.filter((f) => f.severity === 'error').length,
      warningCount: findings.filter((f) => f.severity === 'warning').length,
      infoCount: findings.filter((f) => f.severity === 'info').length,
      totalTaxablePaisa,
      totalIgstPaisa,
      totalCgstPaisa,
      totalSgstPaisa,
      totalCessPaisa,
      totalInvoiceValuePaisa,
    },
    findings,
    findingsByRow,
    penaltyStatuteNote: penaltyStatuteNoteForFY(options.financialYearStartYear),
  };
}
