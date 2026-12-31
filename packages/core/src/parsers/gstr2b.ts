import { z } from 'zod';
// Prevent Zod v4 from probing Function("") under strict Content-Security-Policy
z.config({ jitless: true });
import { parseRupeesToPaisa } from '../money.js';
import { normalizeInvoiceNumber } from '../reconcile/normalize.js';
import { parseIndianDate } from '../parsers/dates.js';
import type { CanonicalInwardDoc, DocType, ImsAction } from '../types.js';

const numOrStr = z.union([z.number(), z.string()]).optional().nullable();

const gstr2bInvSchema = z.object({
  inum: z.string(),
  idt: z.string().optional().nullable(),
  val: numOrStr,
  pos: z.string().optional().nullable(),
  rchrg: z.string().optional().nullable(),
  itcavl: z.string().optional().nullable(),
  rsn: z.string().optional().nullable(),
  txval: numOrStr,
  igst: numOrStr,
  cgst: numOrStr,
  sgst: numOrStr,
  cess: numOrStr,
  CESS: numOrStr,
  imsStatus: z.string().optional().nullable(),
  items: z.array(z.any()).optional(),
  itm_det: z.array(z.any()).optional(),
});

const gstr2bNoteSchema = z.object({
  ntty: z.string().optional().nullable(),
  ntnum: z.string().optional().nullable(),
  nt_num: z.string().optional().nullable(),
  ntdt: z.string().optional().nullable(),
  nt_dt: z.string().optional().nullable(),
  inum: z.string().optional().nullable(),
  val: numOrStr,
  itcavl: z.string().optional().nullable(),
  rsn: z.string().optional().nullable(),
  txval: numOrStr,
  igst: numOrStr,
  cgst: numOrStr,
  sgst: numOrStr,
  cess: numOrStr,
  CESS: numOrStr,
  imsStatus: z.string().optional().nullable(),
});

const gstr2bSupplierSchema = z.object({
  ctin: z.string(),
  trdnm: z.string().optional().nullable(),
  supfildt: z.string().optional().nullable(),
  supprd: z.string().optional().nullable(),
  inv: z.array(gstr2bInvSchema).optional(),
  nt: z.array(gstr2bNoteSchema).optional(),
});

const gstr2bRootSchema = z.object({
  gstin: z.string().optional(),
  rtnprd: z.string().optional(),
  gendt: z.string().optional(),
  data: z.object({
    docdata: z
      .object({
        b2b: z.array(gstr2bSupplierSchema).optional(),
        b2ba: z.array(gstr2bSupplierSchema).optional(),
        cdnr: z.array(gstr2bSupplierSchema).optional(),
        cdnra: z.array(gstr2bSupplierSchema).optional(),
      })
      .optional(),
  }),
});

export interface ParsedGstr2bResult {
  recipientGstin: string | null;
  returnPeriod: string | null;
  generatedDate: string | null;
  docs: CanonicalInwardDoc[];
}

function toPaisa(v: number | string | null | undefined): number {
  return parseRupeesToPaisa(v ?? 0).paisa ?? 0;
}

function parseImsStatus(raw: string | null | undefined): ImsAction {
  const s = (raw ?? '').trim().toUpperCase();
  if (s === 'A' || s.startsWith('ACC')) return 'A';
  if (s === 'R' || s.startsWith('REJ')) return 'R';
  if (s === 'P' || s.startsWith('PEN')) return 'P';
  return 'NONE';
}

function sumTaxFields(doc: {
  txval?: number | string | null;
  igst?: number | string | null;
  cgst?: number | string | null;
  sgst?: number | string | null;
  cess?: number | string | null;
  CESS?: number | string | null;
  items?: Array<Record<string, unknown>>;
  itm_det?: Array<Record<string, unknown>>;
}) {
  let txval = toPaisa(doc.txval);
  let igst = toPaisa(doc.igst);
  let cgst = toPaisa(doc.cgst);
  let sgst = toPaisa(doc.sgst);
  let cess = toPaisa(doc.cess ?? doc.CESS);

  // Some GST portal GSTR-2B exports omit top-level totals and nest amounts inside items[].itm_det
  if (txval === 0 && igst === 0 && cgst === 0 && sgst === 0 && cess === 0) {
    const nested = doc.items ?? doc.itm_det ?? [];
    for (const item of nested) {
      const det = (item.itm_det as Record<string, unknown> | undefined) ?? item;
      txval += toPaisa(det.txval as number | string | null | undefined);
      igst += toPaisa((det.igst ?? det.iamt) as number | string | null | undefined);
      cgst += toPaisa((det.cgst ?? det.camt) as number | string | null | undefined);
      sgst += toPaisa((det.sgst ?? det.samt) as number | string | null | undefined);
      cess += toPaisa((det.cess ?? det.CESS ?? det.csamt) as number | string | null | undefined);
    }
  }
  return { txval, igst, cgst, sgst, cess, totalTax: igst + cgst + sgst + cess };
}

export function parseGstr2bJson(rawJson: unknown): ParsedGstr2bResult {
  const parsed = gstr2bRootSchema.safeParse(rawJson);
  if (!parsed.success) {
    throw new Error(
      `Invalid GSTR-2B JSON schema: ${parsed.error.issues[0]?.path.join('.') || 'root'} — ${parsed.error.issues[0]?.message || 'unexpected structure'}`,
    );
  }

  const root = parsed.data;
  const docdata = root.data.docdata ?? {};
  const docs: CanonicalInwardDoc[] = [];
  let seq = 0;

  const pushInvoices = (list: z.infer<typeof gstr2bSupplierSchema>[] | undefined, isAmendment: boolean) => {
    for (const sup of list ?? []) {
      const ctin = sup.ctin.trim().toUpperCase();
      for (const inv of sup.inv ?? []) {
        const { txval, igst, cgst, sgst, cess, totalTax } = sumTaxFields(inv);
        const val = inv.val !== undefined && inv.val !== null ? toPaisa(inv.val) : txval + totalTax;
        const norm = normalizeInvoiceNumber(inv.inum);
        docs.push({
          id: `GSTR2B-${++seq}`,
          source: 'GSTR2B',
          supplierGstin: ctin,
          supplierName: sup.trdnm ?? null,
          docType: 'INV',
          docNumber: inv.inum.trim(),
          normalizedDocNumber: norm.normalized,
          docDate: parseIndianDate(inv.idt),
          reverseCharge: (inv.rchrg ?? '').toUpperCase() === 'Y',
          itcAvailable: inv.itcavl === 'N' ? 'N' : inv.itcavl === 'Y' ? 'Y' : 'UNKNOWN',
          itcReason: inv.rsn ?? undefined,
          amounts: { taxableValue: txval, igst, cgst, sgst, cess, totalTax, invoiceValue: val },
          filingPeriod: sup.supprd ?? root.rtnprd,
          supplierFilingDate: parseIndianDate(sup.supfildt),
          isAmendment,
          currentImsAction: parseImsStatus(inv.imsStatus),
        });
      }
    }
  };

  const pushNotes = (list: z.infer<typeof gstr2bSupplierSchema>[] | undefined, isAmendment: boolean) => {
    for (const sup of list ?? []) {
      const ctin = sup.ctin.trim().toUpperCase();
      for (const nt of sup.nt ?? []) {
        const num = (nt.ntnum ?? nt.nt_num ?? nt.inum ?? '').trim();
        if (!num) continue;
        const docType: DocType = (nt.ntty ?? 'C').toUpperCase().startsWith('D') ? 'DRN' : 'CRN';
        const txval = toPaisa(nt.txval);
        const igst = toPaisa(nt.igst);
        const cgst = toPaisa(nt.cgst);
        const sgst = toPaisa(nt.sgst);
        const cess = toPaisa(nt.cess ?? nt.CESS);
        const totalTax = igst + cgst + sgst + cess;
        const val = nt.val !== undefined && nt.val !== null ? toPaisa(nt.val) : txval + totalTax;
        const norm = normalizeInvoiceNumber(num);
        docs.push({
          id: `GSTR2B-${++seq}`,
          source: 'GSTR2B',
          supplierGstin: ctin,
          supplierName: sup.trdnm ?? null,
          docType,
          docNumber: num,
          normalizedDocNumber: norm.normalized,
          docDate: parseIndianDate(nt.ntdt ?? nt.nt_dt),
          reverseCharge: false,
          itcAvailable: nt.itcavl === 'N' ? 'N' : nt.itcavl === 'Y' ? 'Y' : 'UNKNOWN',
          itcReason: nt.rsn ?? undefined,
          amounts: { taxableValue: txval, igst, cgst, sgst, cess, totalTax, invoiceValue: val },
          filingPeriod: sup.supprd ?? root.rtnprd,
          supplierFilingDate: parseIndianDate(sup.supfildt),
          originalDocNumber: nt.inum ?? undefined,
          isAmendment,
          currentImsAction: parseImsStatus(nt.imsStatus),
        });
      }
    }
  };

  pushInvoices(docdata.b2b, false);
  pushInvoices(docdata.b2ba, true);
  pushNotes(docdata.cdnr, false);
  pushNotes(docdata.cdnra, true);

  return {
    recipientGstin: root.gstin ?? null,
    returnPeriod: root.rtnprd ?? null,
    generatedDate: root.gendt ?? null,
    docs,
  };
}
