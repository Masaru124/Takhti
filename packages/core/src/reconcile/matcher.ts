import { normalizeInvoiceNumber } from './normalize.js';
import { formatInr } from '../money.js';
import type {
  CanonicalInwardDoc,
  Finding,
  ImsAction,
  Paisa,
  ReconcileBucket,
  ReconcileConfig,
  ReconcileMatchPair,
  ReconcileSummary,
} from '../types.js';

function diffDaysIso(a: string | null, b: string | null): number | null {
  if (!a || !b) return null;
  const pa = a.split('-').map(Number);
  const pb = b.split('-').map(Number);
  const da = Date.UTC(pa[0] ?? 0, (pa[1] ?? 1) - 1, pa[2] ?? 1);
  const db = Date.UTC(pb[0] ?? 0, (pb[1] ?? 1) - 1, pb[2] ?? 1);
  return Math.round((da - db) / 86_400_000);
}

function classifyTaxHeadMismatch(books: CanonicalInwardDoc, portal: CanonicalInwardDoc): boolean {
  const bIgst = Math.abs(books.amounts.igst) > 0;
  const bCgstSgst = Math.abs(books.amounts.cgst) > 0 || Math.abs(books.amounts.sgst) > 0;
  const pIgst = Math.abs(portal.amounts.igst) > 0;
  const pCgstSgst = Math.abs(portal.amounts.cgst) > 0 || Math.abs(portal.amounts.sgst) > 0;
  return (bIgst && pCgstSgst && !pIgst) || (bCgstSgst && pIgst && !pCgstSgst);
}

function isCreditNotePendingBlocked(doc: CanonicalInwardDoc): { blocked: boolean; reason?: string } {
  if (doc.docType !== 'CRN') return { blocked: false };
  if (doc.priorOriginalRejected) {
    return {
      blocked: true,
      reason: 'Pending is disallowed for an already-rejected original credit note or downward amendment of a rejected credit note.',
    };
  }
  if (doc.isAmendment && doc.amounts.invoiceValue > 0 && doc.currentImsAction === 'R') {
    return {
      blocked: true,
      reason: 'Pending is disallowed for already-rejected credit notes or upward credit-note amendments.',
    };
  }
  return { blocked: false };
}

function buildMatchedPair(
  books: CanonicalInwardDoc,
  portal: CanonicalInwardDoc,
  matchPass: 'EXACT' | 'NORMALIZED_KEY' | 'TOLERANT_VALUE_DATE',
  config: ReconcileConfig,
): ReconcileMatchPair {
  const deltas = {
    taxableValue: books.amounts.taxableValue - portal.amounts.taxableValue,
    igst: books.amounts.igst - portal.amounts.igst,
    cgst: books.amounts.cgst - portal.amounts.cgst,
    sgst: books.amounts.sgst - portal.amounts.sgst,
    cess: books.amounts.cess - portal.amounts.cess,
    totalTax: books.amounts.totalTax - portal.amounts.totalTax,
    invoiceValue: books.amounts.invoiceValue - portal.amounts.invoiceValue,
  };

  const findings: Finding[] = [];
  const imsNotes: string[] = [];
  let bucket: ReconcileBucket;
  let suggestedImsAction: ImsAction = 'NONE';

  const headMismatch = classifyTaxHeadMismatch(books, portal);
  const valDeltaAbs = Math.abs(deltas.invoiceValue);
  const taxDeltaAbs = Math.abs(deltas.totalTax);
  const sameDate = books.docDate === portal.docDate;

  if (headMismatch) {
    bucket = 'TAX_HEAD_MISMATCH';
    suggestedImsAction = 'P';
    findings.push({
      ruleId: 'TKT-REC-003',
      severity: 'error',
      rowIndex: books.sourceRowNumber ?? -1,
      sourceRowNumber: books.sourceRowNumber,
      message: `Tax-head mismatch between Books and Portal for ${portal.docNumber} (CGST+SGST vs IGST).`,
      suggestion: 'Do not auto-accept in IMS; verify Place of Supply and request supplier amendment if incorrect.',
      citation: 'Sec 7/8 IGST Act; Sec 77 CGST relief',
    });
  } else if (valDeltaAbs === 0 && taxDeltaAbs === 0 && sameDate && matchPass === 'EXACT') {
    bucket = 'MATCHED';
    suggestedImsAction = portal.itcAvailable === 'N' ? 'NONE' : 'A';
  } else if (valDeltaAbs <= config.amountTolerancePaisa && taxDeltaAbs <= config.amountTolerancePaisa) {
    bucket = 'MATCHED_TOLERANCE';
    suggestedImsAction = portal.itcAvailable === 'N' ? 'NONE' : 'A';
    if (matchPass !== 'EXACT') {
      imsNotes.push(`Matched via ${matchPass === 'NORMALIZED_KEY' ? 'normalized invoice number' : 'tolerant value/date'} pass.`);
    }
  } else {
    bucket = 'VALUE_MISMATCH';
    suggestedImsAction = 'P';
    findings.push({
      ruleId: 'TKT-REC-002',
      severity: 'error',
      rowIndex: books.sourceRowNumber ?? -1,
      sourceRowNumber: books.sourceRowNumber,
      message: `Value/tax mismatch for ${portal.docNumber}: Invoice Δ ${formatInr(deltas.invoiceValue)}, Tax Δ ${formatInr(deltas.totalTax)}.`,
      suggestion: 'Compare line-item rate/discount against supplier invoice before accepting in IMS.',
      citation: 'GSTR-2B / IMS reconciliation',
    });
  }

  if (suggestedImsAction === 'P') {
    const cnCheck = isCreditNotePendingBlocked(portal);
    if (cnCheck.blocked) {
      suggestedImsAction = 'R';
      findings.push({
        ruleId: 'TKT-IMS-002',
        severity: 'warning',
        rowIndex: books.sourceRowNumber ?? -1,
        sourceRowNumber: books.sourceRowNumber,
        message: cnCheck.reason ?? 'IMS Pending action restricted for this credit note.',
        suggestion: 'Choose Accept or Reject explicitly.',
        citation: 'GST IMS Credit Note rules',
      });
    } else if (portal.docType === 'CRN') {
      findings.push({
        ruleId: 'TKT-IMS-003',
        severity: 'warning',
        rowIndex: books.sourceRowNumber ?? -1,
        sourceRowNumber: books.sourceRowNumber,
        message: 'Credit notes kept Pending beyond 1 subsequent tax period become deemed accepted.',
        suggestion: 'Resolve this credit note in the next cycle.',
        citation: 'GST IMS Credit Note Pending Limit',
      });
    }
  }

  return { bucket, matchPass, booksDoc: books, portalDoc: portal, deltas, suggestedImsAction, imsNotes, findings };
}

/**
 * 3-pass deterministic reconciliation scoped strictly by (supplierGstin, docType).
 * Guarantees conservation: every input doc lands in exactly one output entry.
 */
export function reconcileInwardDocs(
  booksDocs: CanonicalInwardDoc[],
  portalDocs: CanonicalInwardDoc[],
  config: ReconcileConfig,
): { pairs: ReconcileMatchPair[]; summary: ReconcileSummary } {
  const normOpts = {
    ignoreLeadingZeros: config.ignoreLeadingZeros,
    stripFinancialYearPrefix: config.stripFinancialYearPrefix,
  };

  const prep = (docs: CanonicalInwardDoc[]) =>
    docs.map((d) => ({
      ...d,
      supplierGstin: d.supplierGstin.trim().toUpperCase(),
      normalizedDocNumber: normalizeInvoiceNumber(d.docNumber, normOpts).normalized,
    }));

  const books = prep(booksDocs);
  const portal = prep(portalDocs);

  const usedBooks = new Set<string>();
  const usedPortal = new Set<string>();
  const pairs: ReconcileMatchPair[] = [];

  // Pre-step: detect duplicate (supplierGstin, docType, upper(docNumber)) inside each source
  const markDuplicates = (docs: CanonicalInwardDoc[], side: 'BOOKS' | 'PORTAL') => {
    const groups = new Map<string, CanonicalInwardDoc[]>();
    for (const d of docs) {
      const k = `${d.supplierGstin}|${d.docType}|${d.docNumber.trim().toUpperCase()}`;
      const list = groups.get(k) ?? [];
      list.push(d);
      groups.set(k, list);
    }
    for (const list of groups.values()) {
      if (list.length > 1) {
        for (const d of list) {
          if (side === 'BOOKS') usedBooks.add(d.id);
          else usedPortal.add(d.id);
          pairs.push({
            bucket: 'AMBIGUOUS_OR_DUPLICATE',
            matchPass: 'NONE',
            booksDoc: side === 'BOOKS' ? d : null,
            portalDoc: side === 'PORTAL' ? d : null,
            deltas: null,
            suggestedImsAction: side === 'PORTAL' ? 'P' : null,
            imsNotes: [`Duplicate document number in ${side === 'BOOKS' ? 'Purchase Register' : 'Portal data'} (${list.length} occurrences).`],
            findings: [
              {
                ruleId: 'TKT-REC-005',
                severity: 'warning',
                rowIndex: d.sourceRowNumber ?? -1,
                sourceRowNumber: d.sourceRowNumber,
                message: `Duplicate ${d.docType} "${d.docNumber}" for supplier ${d.supplierGstin} in ${side}.`,
                suggestion: 'Deduplicate before auto-matching or accepting in IMS.',
              },
            ],
          });
        }
      }
    }
  };

  markDuplicates(books, 'BOOKS');
  markDuplicates(portal, 'PORTAL');

  // Pass 1: exact (supplierGstin, docType, trimmedUpper(docNumber))
  const exactPortal = new Map<string, CanonicalInwardDoc[]>();
  for (const p of portal) {
    if (usedPortal.has(p.id)) continue;
    const k = `${p.supplierGstin}|${p.docType}|${p.docNumber.trim().toUpperCase()}`;
    const list = exactPortal.get(k) ?? [];
    list.push(p);
    exactPortal.set(k, list);
  }
  for (const b of books) {
    if (usedBooks.has(b.id)) continue;
    const k = `${b.supplierGstin}|${b.docType}|${b.docNumber.trim().toUpperCase()}`;
    const hits = (exactPortal.get(k) ?? []).filter((p) => !usedPortal.has(p.id));
    if (hits.length === 1 && hits[0]) {
      usedBooks.add(b.id);
      usedPortal.add(hits[0].id);
      pairs.push(buildMatchedPair(b, hits[0], 'EXACT', config));
    }
  }

  // Pass 2: normalized key (supplierGstin, docType, normalizedDocNumber)
  const normBooks = new Map<string, CanonicalInwardDoc[]>();
  const normPortal = new Map<string, CanonicalInwardDoc[]>();
  for (const b of books) {
    if (usedBooks.has(b.id)) continue;
    const k = `${b.supplierGstin}|${b.docType}|${b.normalizedDocNumber}`;
    const list = normBooks.get(k) ?? [];
    list.push(b);
    normBooks.set(k, list);
  }
  for (const p of portal) {
    if (usedPortal.has(p.id)) continue;
    const k = `${p.supplierGstin}|${p.docType}|${p.normalizedDocNumber}`;
    const list = normPortal.get(k) ?? [];
    list.push(p);
    normPortal.set(k, list);
  }
  for (const [k, bList] of normBooks.entries()) {
    const pList = normPortal.get(k) ?? [];
    if (bList.length === 1 && pList.length === 1 && bList[0] && pList[0]) {
      usedBooks.add(bList[0].id);
      usedPortal.add(pList[0].id);
      pairs.push(buildMatchedPair(bList[0], pList[0], 'NORMALIZED_KEY', config));
    }
  }

  // Pass 3: tolerant (same supplierGstin + docType + numericTail + tolerance + date window)
  const portalByGroup = new Map<string, CanonicalInwardDoc[]>();
  for (const p of portal) {
    if (usedPortal.has(p.id)) continue;
    const gk = `${p.supplierGstin}|${p.docType}`;
    const list = portalByGroup.get(gk) ?? [];
    list.push(p);
    portalByGroup.set(gk, list);
  }
  for (const b of books) {
    if (usedBooks.has(b.id)) continue;
    const bTail = normalizeInvoiceNumber(b.docNumber, normOpts).numericTail;
    if (!bTail) continue;
    const gk = `${b.supplierGstin}|${b.docType}`;
    const candidates = (portalByGroup.get(gk) ?? []).filter((p) => {
      if (usedPortal.has(p.id)) return false;
      const pTail = normalizeInvoiceNumber(p.docNumber, normOpts).numericTail;
      if (pTail !== bTail) return false;
      if (Math.abs(b.amounts.invoiceValue - p.amounts.invoiceValue) > config.amountTolerancePaisa) return false;
      const dd = diffDaysIso(b.docDate, p.docDate);
      if (dd !== null && Math.abs(dd) > config.dateToleranceDays) return false;
      return true;
    });
    if (candidates.length === 1 && candidates[0]) {
      usedBooks.add(b.id);
      usedPortal.add(candidates[0].id);
      pairs.push(buildMatchedPair(b, candidates[0], 'TOLERANT_VALUE_DATE', config));
    }
  }

  // Remaining unmatched BOOKS -> MISSING_IN_PORTAL (TKT-REC-001)
  for (const b of books) {
    if (usedBooks.has(b.id)) continue;
    pairs.push({
      bucket: 'MISSING_IN_PORTAL',
      matchPass: 'NONE',
      booksDoc: b,
      portalDoc: null,
      deltas: null,
      suggestedImsAction: null,
      imsNotes: ['Follow up with supplier to file/amend GSTR-1 so ITC appears in GSTR-2B/IMS.'],
      findings: [
        {
          ruleId: 'TKT-REC-001',
          severity: 'warning',
          rowIndex: b.sourceRowNumber ?? -1,
          sourceRowNumber: b.sourceRowNumber,
          message: `Present in Books (${b.docNumber}) but missing in GSTR-2B / IMS portal data.`,
          suggestion: 'Do not claim ITC yet; ask supplier to upload this document in GSTR-1/IFF.',
        },
      ],
    });
  }

  // Remaining unmatched PORTAL -> MISSING_IN_BOOKS (TKT-REC-004 + TKT-IMS-001)
  for (const p of portal) {
    if (usedPortal.has(p.id)) continue;
    const cnCheck = isCreditNotePendingBlocked(p);
    const findings: Finding[] = [
      {
        ruleId: 'TKT-REC-004',
        severity: 'warning',
        rowIndex: p.sourceRowNumber ?? -1,
        sourceRowNumber: p.sourceRowNumber,
        message: `Present on Portal (${p.docNumber}) but missing in Purchase Register.`,
        suggestion: 'Check WhatsApp/email bills or goods-in-transit before accepting.',
      },
      {
        ruleId: 'TKT-IMS-001',
        severity: 'warning',
        rowIndex: p.sourceRowNumber ?? -1,
        sourceRowNumber: p.sourceRowNumber,
        message: 'Deemed-acceptance risk: unactioned IMS records auto-flow into GSTR-2B.',
        suggestion: cnCheck.blocked
          ? 'Pending is blocked for this credit note — mark Accept or Reject explicitly.'
          : 'Mark Pending (P) if still verifying goods/bill, or Reject (R) if not yours.',
        citation: 'GST IMS rules',
      },
    ];
    if (cnCheck.blocked) {
      findings.push({
        ruleId: 'TKT-IMS-002',
        severity: 'warning',
        rowIndex: p.sourceRowNumber ?? -1,
        sourceRowNumber: p.sourceRowNumber,
        message: cnCheck.reason ?? 'IMS Pending disallowed for this credit note.',
        suggestion: 'Choose Accept or Reject.',
      });
    }
    pairs.push({
      bucket: 'MISSING_IN_BOOKS',
      matchPass: 'NONE',
      booksDoc: null,
      portalDoc: p,
      deltas: null,
      suggestedImsAction: cnCheck.blocked ? 'R' : 'P',
      imsNotes: ['Verify whether bill was missed in books before GSTR-3B filing locks IMS.'],
      findings,
    });
  }

  const bucketCounts: Record<ReconcileBucket, number> = {
    MATCHED: 0,
    MATCHED_TOLERANCE: 0,
    VALUE_MISMATCH: 0,
    TAX_HEAD_MISMATCH: 0,
    MISSING_IN_BOOKS: 0,
    MISSING_IN_PORTAL: 0,
    AMBIGUOUS_OR_DUPLICATE: 0,
  };
  let booksTaxTotal: Paisa = 0;
  let portalTaxTotal: Paisa = 0;

  for (const b of books) booksTaxTotal += b.amounts.totalTax;
  for (const p of portal) portalTaxTotal += p.amounts.totalTax;
  for (const pair of pairs) bucketCounts[pair.bucket]++;

  const summary: ReconcileSummary = {
    totalBooksDocs: books.length,
    totalPortalDocs: portal.length,
    bucketCounts,
    booksTaxTotalPaisa: booksTaxTotal,
    portalTaxTotalPaisa: portalTaxTotal,
    taxDeltaPaisa: booksTaxTotal - portalTaxTotal,
  };

  return { pairs, summary };
}
