import type { HeaderDetectionResult } from '../types.js';

const MAX_HEADER_SCAN_ROWS = 15;

const KNOWN_HEADER_KEYWORDS = [
  'gstin',
  'invoice',
  'inv no',
  'inv#',
  'bill no',
  'voucher',
  'date',
  'party',
  'customer',
  'supplier',
  'buyer',
  'taxable',
  'igst',
  'cgst',
  'sgst',
  'utgst',
  'cess',
  'hsn',
  'sac',
  'place of supply',
  'pos',
  'rate',
  'total',
  'amount',
  'reverse charge',
  'rcm',
];

export function normalizeHeaderLabel(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Finds the most likely header row inside messy Tally/Zoho/Excel exports
 * that often prepend 2–8 title/period/blank rows.
 */
export function detectHeaderRow(rows: string[][]): HeaderDetectionResult {
  if (rows.length === 0) {
    return { headerRowIndex: 0, headers: [], dataRows: [] };
  }

  let bestIndex = 0;
  let bestScore = -1;
  const scanLimit = Math.min(rows.length, MAX_HEADER_SCAN_ROWS);

  for (let i = 0; i < scanLimit; i++) {
    const row = rows[i] ?? [];
    const nonEmpty = row.map((c) => c.trim()).filter(Boolean);
    if (nonEmpty.length < 2) continue;

    let keywordHits = 0;
    for (const cell of nonEmpty) {
      const norm = normalizeHeaderLabel(cell);
      if (KNOWN_HEADER_KEYWORDS.some((kw) => norm === kw || norm.includes(kw))) {
        keywordHits++;
      }
    }

    const score = keywordHits * 10 + Math.min(nonEmpty.length, 20);
    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }

  const rawHeaders = rows[bestIndex] ?? [];
  const headers = rawHeaders.map((h, idx) => {
    const trimmed = h.trim();
    return trimmed || `Column ${idx + 1}`;
  });
  const dataRows = rows.slice(bestIndex + 1).filter((r) => r.some((cell) => cell.trim() !== ''));

  return { headerRowIndex: bestIndex, headers, dataRows };
}

export interface ColumnAliasSpec {
  key: string;
  label: string;
  required?: boolean;
  aliases: string[];
}

export const SALES_COLUMN_SPECS: ColumnAliasSpec[] = [
  {
    key: 'invoiceNumber',
    label: 'Invoice Number',
    required: true,
    aliases: ['invoice number', 'invoice no', 'inv no', 'inv number', 'bill no', 'voucher no', 'vch no', 'doc no', 'document number'],
  },
  {
    key: 'invoiceDate',
    label: 'Invoice Date',
    required: true,
    aliases: ['invoice date', 'inv date', 'bill date', 'voucher date', 'doc date', 'date'],
  },
  {
    key: 'docType',
    label: 'Document Type',
    aliases: ['doc type', 'document type', 'voucher type', 'vch type', 'type'],
  },
  {
    key: 'recipientGstin',
    label: 'Recipient GSTIN',
    aliases: ['recipient gstin', 'customer gstin', 'buyer gstin', 'party gstin', 'gstin uin', 'gstin', 'uin', 'ctin'],
  },
  {
    key: 'recipientName',
    label: 'Recipient Name',
    aliases: ['recipient name', 'customer name', 'buyer name', 'party name', 'particulars', 'name', 'receiver name'],
  },
  {
    key: 'recipientAddress',
    label: 'Recipient Address',
    aliases: ['recipient address', 'customer address', 'billing address', 'address'],
  },
  {
    key: 'placeOfSupply',
    label: 'Place of Supply',
    aliases: ['place of supply', 'pos', 'supply state', 'destination state', 'state code', 'state'],
  },
  {
    key: 'supplyType',
    label: 'Supply Type',
    aliases: ['supply type', 'customer type', 'invoice type', 'b2b b2c', 'export type'],
  },
  {
    key: 'reverseCharge',
    label: 'Reverse Charge',
    aliases: ['reverse charge', 'rcm', 'rchrg'],
  },
  {
    key: 'hsnOrSac',
    label: 'HSN / SAC',
    aliases: ['hsn sac', 'hsn', 'sac', 'hsn code', 'sac code', 'hsn sc'],
  },
  {
    key: 'description',
    label: 'Description',
    aliases: ['description', 'item description', 'item name', 'goods services', 'product'],
  },
  {
    key: 'quantity',
    label: 'Quantity',
    aliases: ['quantity', 'qty', 'total quantity'],
  },
  {
    key: 'uqc',
    label: 'UQC / Unit',
    aliases: ['uqc', 'unit', 'uom'],
  },
  {
    key: 'rate',
    label: 'GST Rate (%)',
    aliases: ['gst rate', 'tax rate', 'rate', 'rate percent'],
  },
  {
    key: 'taxableValue',
    label: 'Taxable Value',
    required: true,
    aliases: ['taxable value', 'taxable value inr', 'taxable amount', 'taxable', 'assessable value', 'net amount', 'subtotal'],
  },
  {
    key: 'igst',
    label: 'IGST',
    aliases: ['igst', 'igst inr', 'igst amount', 'integrated tax', 'integrated tax amount'],
  },
  {
    key: 'cgst',
    label: 'CGST',
    aliases: ['cgst', 'cgst inr', 'cgst amount', 'central tax', 'central tax amount'],
  },
  {
    key: 'sgst',
    label: 'SGST / UTGST',
    aliases: ['sgst', 'sgst inr', 'utgst', 'sgst utgst', 'sgst amount', 'state tax', 'state ut tax'],
  },
  {
    key: 'cess',
    label: 'Cess',
    aliases: ['cess', 'cess inr', 'cess amount'],
  },
  {
    key: 'invoiceValue',
    label: 'Invoice Value (Total)',
    required: true,
    aliases: ['invoice value', 'invoice total inr', 'total invoice value', 'gross total', 'total amount', 'bill amount', 'grand total', 'invoice total', 'total'],
  },
  {
    key: 'tcs',
    label: 'TCS Amount',
    aliases: ['tcs', 'tcs amount', 'tcs inr', 'tax collected at source'],
  },
  {
    key: 'irn',
    label: 'IRN / E-Invoice',
    aliases: ['irn', 'e invoice', 'einvoice irn', 'ack no'],
  },
];

/**
 * Suggests column mappings from detected header labels without overwriting duplicate assignments.
 */
export function autoMapColumns(headers: string[], specs: ColumnAliasSpec[]): Record<string, string> {
  const mapping: Record<string, string> = {};
  const usedHeaders = new Set<string>();
  const normalizedPairs = headers.map((raw) => ({ raw, norm: normalizeHeaderLabel(raw) }));

  // Pass 1: exact alias matches
  for (const spec of specs) {
    for (const alias of spec.aliases) {
      const hit = normalizedPairs.find((h) => !usedHeaders.has(h.raw) && h.norm === alias);
      if (hit) {
        mapping[spec.key] = hit.raw;
        usedHeaders.add(hit.raw);
        break;
      }
    }
  }

  // Pass 2: substring matches for unmapped fields
  for (const spec of specs) {
    if (mapping[spec.key]) continue;
    for (const alias of spec.aliases) {
      if (alias.length < 3) continue;
      const hit = normalizedPairs.find((h) => !usedHeaders.has(h.raw) && h.norm.includes(alias));
      if (hit) {
        mapping[spec.key] = hit.raw;
        usedHeaders.add(hit.raw);
        break;
      }
    }
  }

  return mapping;
}

export const PURCHASE_COLUMN_SPECS: ColumnAliasSpec[] = [
  { key: 'supplierGstin', label: 'Supplier GSTIN', required: true, aliases: ['supplier gstin', 'vendor gstin', 'party gstin', 'gstin of supplier', 'gstin uin', 'gstin', 'ctin'] },
  { key: 'supplierName', label: 'Supplier Name', aliases: ['supplier name', 'vendor name', 'trade name', 'legal name', 'party name', 'particulars'] },
  { key: 'docType', label: 'Doc Type (INV/CRN/DRN)', aliases: ['doc type', 'document type', 'voucher type', 'note type', 'type'] },
  { key: 'docNumber', label: 'Invoice / Note No', required: true, aliases: ['invoice number', 'invoice no', 'document number', 'doc no', 'bill no', 'voucher no', 'vch no', 'inv no', 'inum'] },
  { key: 'docDate', label: 'Invoice / Note Date', required: true, aliases: ['invoice date', 'document date', 'doc date', 'bill date', 'voucher date', 'inv date', 'date', 'idt'] },
  { key: 'taxableValue', label: 'Taxable Value', required: true, aliases: ['taxable value', 'taxable amount', 'taxable', 'assessable value', 'txval'] },
  { key: 'igst', label: 'IGST', aliases: ['igst', 'integrated tax', 'igst amount'] },
  { key: 'cgst', label: 'CGST', aliases: ['cgst', 'central tax', 'cgst amount'] },
  { key: 'sgst', label: 'SGST / UTGST', aliases: ['sgst', 'utgst', 'state tax', 'sgst utgst', 'sgst amount'] },
  { key: 'cess', label: 'Cess', aliases: ['cess', 'cess amount'] },
  { key: 'invoiceValue', label: 'Invoice Value (Total)', required: true, aliases: ['invoice value', 'document value', 'total invoice value', 'gross total', 'total amount', 'bill amount', 'val', 'total'] },
  { key: 'reverseCharge', label: 'Reverse Charge', aliases: ['reverse charge', 'rcm', 'rchrg'] },
  { key: 'itcAvailable', label: 'ITC Available', aliases: ['itc available', 'itc eligibility', 'itcavl'] },
  { key: 'imsStatus', label: 'Current IMS Action', aliases: ['current ims action status', 'ims status', 'ims action', 'action status'] },
];

export const PAYABLE_COLUMN_SPECS: ColumnAliasSpec[] = [
  { key: 'supplierName', label: 'Supplier Name', required: true, aliases: ['supplier name', 'vendor name', 'party name', 'particulars', 'supplier'] },
  { key: 'supplierGstin', label: 'Supplier GSTIN', aliases: ['supplier gstin', 'vendor gstin', 'gstin'] },
  { key: 'invoiceNumber', label: 'Invoice Number', required: true, aliases: ['invoice number', 'invoice no', 'bill no', 'voucher no', 'doc no'] },
  { key: 'invoiceDate', label: 'Invoice Date', required: true, aliases: ['invoice date', 'bill date', 'date', 'inv date'] },
  { key: 'acceptanceDate', label: 'Acceptance Date', aliases: ['acceptance date', 'delivery date', 'grn date', 'accepted on'] },
  { key: 'agreedDueDays', label: 'Agreed Credit Days', aliases: ['agreed days', 'credit days', 'due days', 'terms days'] },
  { key: 'hasWrittenAgreement', label: 'Written Agreement (Y/N)', aliases: ['written agreement', 'agreement', 'has agreement'] },
  { key: 'paidDate', label: 'Paid Date', aliases: ['paid date', 'payment date', 'settled date'] },
  { key: 'amountUnpaid', label: 'Unpaid Amount (₹)', required: true, aliases: ['unpaid amount', 'pending amount', 'outstanding', 'balance due', 'amount due', 'payable', 'amount'] },
  { key: 'itcClaimed', label: 'ITC Claimed (₹)', aliases: ['itc claimed', 'itc amount', 'gst credit', 'tax amount', 'itc'] },
  { key: 'udyamClass', label: 'Udyam Class', aliases: ['udyam class', 'msme class', 'udyam', 'msme type', 'category'] },
];
