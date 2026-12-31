import { z } from 'zod';
// Keep Zod v4 CSP-safe (no Function("") probe)
z.config({ jitless: true });
import type {
  CanonicalInwardDoc,
  Finding,
  ReconcileMatchPair,
  RolloverEvaluation,
  TakhtiImsPendingSnapshot,
  TakhtiImsPendingSnapshotItem,
} from '../types.js';

const snapshotItemSchema = z.object({
  supplierGstin: z.string(),
  docType: z.enum(['INV', 'CRN', 'DRN', 'BOS']),
  docNumber: z.string(),
  normalizedDocNumber: z.string(),
  docDate: z.string().nullable(),
  invoiceValuePaisa: z.number().int(),
  totalTaxPaisa: z.number().int(),
  firstPendingPeriod: z.string().regex(/^\d{4}-\d{2}$/),
  monthsPending: z.number().int().min(0),
});

const snapshotSchema = z.object({
  schemaVersion: z.literal(1),
  recipientGstin: z.string().nullable(),
  snapshotPeriod: z.string().regex(/^\d{4}-\d{2}$/),
  exportedAt: z.string(),
  items: z.array(snapshotItemSchema),
});

export function monthsBetweenPeriods(laterYm: string, earlierYm: string): number {
  const [ly, lm] = laterYm.split('-').map(Number);
  const [ey, em] = earlierYm.split('-').map(Number);
  return ((ly ?? 0) - (ey ?? 0)) * 12 + ((lm ?? 1) - (em ?? 1));
}

export function parsePendingSnapshotJson(raw: unknown): TakhtiImsPendingSnapshot {
  const parsed = snapshotSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Invalid Takhti Pending IMS snapshot: ${parsed.error.issues[0]?.message ?? 'bad format'}`);
  }
  return parsed.data;
}

export function buildPendingSnapshot(params: {
  recipientGstin: string | null;
  snapshotPeriod: string; // YYYY-MM
  exportedAt: string; // YYYY-MM-DD
  pairs: ReconcileMatchPair[];
  priorSnapshot?: TakhtiImsPendingSnapshot | null;
}): TakhtiImsPendingSnapshot {
  const priorByKey = new Map<string, TakhtiImsPendingSnapshotItem>();
  for (const item of params.priorSnapshot?.items ?? []) {
    priorByKey.set(`${item.supplierGstin}|${item.docType}|${item.normalizedDocNumber}`, item);
  }

  const items: TakhtiImsPendingSnapshotItem[] = [];
  for (const p of params.pairs) {
    if (p.suggestedImsAction !== 'P' || !p.portalDoc) continue;
    const d = p.portalDoc;
    const key = `${d.supplierGstin}|${d.docType}|${d.normalizedDocNumber}`;
    const prev = priorByKey.get(key);
    const firstPendingPeriod = prev?.firstPendingPeriod ?? params.snapshotPeriod;
    const monthsPending = Math.max(0, monthsBetweenPeriods(params.snapshotPeriod, firstPendingPeriod));
    items.push({
      supplierGstin: d.supplierGstin,
      docType: d.docType,
      docNumber: d.docNumber,
      normalizedDocNumber: d.normalizedDocNumber,
      docDate: d.docDate,
      invoiceValuePaisa: d.amounts.invoiceValue,
      totalTaxPaisa: d.amounts.totalTax,
      firstPendingPeriod,
      monthsPending,
    });
  }

  return {
    schemaVersion: 1,
    recipientGstin: params.recipientGstin,
    snapshotPeriod: params.snapshotPeriod,
    exportedAt: params.exportedAt,
    items,
  };
}

export function evaluatePendingRollover(
  prior: TakhtiImsPendingSnapshot,
  currentPortalDocs: CanonicalInwardDoc[],
  currentRecipientGstin: string | null,
  currentPeriod: string,
): RolloverEvaluation {
  const findings: Finding[] = [];
  const crossClientMismatch = Boolean(
    prior.recipientGstin &&
      currentRecipientGstin &&
      prior.recipientGstin.toUpperCase() !== currentRecipientGstin.toUpperCase(),
  );

  if (crossClientMismatch) {
    findings.push({
      ruleId: 'TKT-IMS-004',
      severity: 'error',
      rowIndex: -1,
      message: `Snapshot GSTIN (${prior.recipientGstin}) does NOT match current portal GSTIN (${currentRecipientGstin}).`,
      suggestion: 'Stop and load the correct client pending snapshot JSON to prevent cross-client mixups.',
    });
    return {
      crossClientMismatch: true,
      periodDiffMonths: monthsBetweenPeriods(currentPeriod, prior.snapshotPeriod),
      overdueCreditNotes: [],
      agedPendingItems: [],
      resolvedSincePrior: [],
      findings,
    };
  }

  const periodDiffMonths = Math.max(0, monthsBetweenPeriods(currentPeriod, prior.snapshotPeriod));
  const currentKeys = new Set(
    currentPortalDocs.map((d) => `${d.supplierGstin}|${d.docType}|${d.normalizedDocNumber}`),
  );

  const overdueCreditNotes: TakhtiImsPendingSnapshotItem[] = [];
  const agedPendingItems: TakhtiImsPendingSnapshotItem[] = [];
  const resolvedSincePrior: TakhtiImsPendingSnapshotItem[] = [];

  for (const item of prior.items) {
    const key = `${item.supplierGstin}|${item.docType}|${item.normalizedDocNumber}`;
    if (!currentKeys.has(key)) {
      resolvedSincePrior.push(item);
      findings.push({
        ruleId: 'TKT-IMS-006',
        severity: 'info',
        rowIndex: -1,
        message: `Previously Pending ${item.docType} ${item.docNumber} (${item.supplierGstin}) is absent from current portal export.`,
        suggestion: 'Confirm whether it was accepted, rejected, or withdrawn by the supplier.',
      });
      continue;
    }

    const totalMonths = Math.max(1, monthsBetweenPeriods(currentPeriod, item.firstPendingPeriod));
    const updated: TakhtiImsPendingSnapshotItem = { ...item, monthsPending: totalMonths };

    if (item.docType === 'CRN' && periodDiffMonths >= 1) {
      overdueCreditNotes.push(updated);
      findings.push({
        ruleId: 'TKT-IMS-004',
        severity: 'error',
        rowIndex: -1,
        message: `Credit Note ${item.docNumber} (${item.supplierGstin}) was Pending since ${item.firstPendingPeriod} — 1-period limit reached!`,
        suggestion: 'Take explicit Accept or Reject action this cycle to avoid deemed acceptance.',
        citation: 'GST IMS 1-period credit note pending limit',
      });
    } else if (periodDiffMonths >= 1) {
      agedPendingItems.push(updated);
      findings.push({
        ruleId: 'TKT-IMS-005',
        severity: 'warning',
        rowIndex: -1,
        message: `${item.docType} ${item.docNumber} (${item.supplierGstin}) has stayed Pending for ${totalMonths} month(s) (since ${item.firstPendingPeriod}).`,
        suggestion: 'Follow up with supplier or resolve before GSTR-3B filing.',
      });
    }
  }

  return {
    crossClientMismatch: false,
    periodDiffMonths,
    overdueCreditNotes,
    agedPendingItems,
    resolvedSincePrior,
    findings,
  };
}
