export type ToolCluster = 'pre-flight' | 'reconcile' | 'paperwork';

export type ToolStatus = 'live' | 'phase-2' | 'phase-3';

export interface ToolDefinition {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  description: string;
  cluster: ToolCluster;
  status: ToolStatus;
  badge: string;
  keywords: string[];
}

export const CLUSTER_LABELS: Record<ToolCluster, { title: string; subtitle: string }> = {
  'pre-flight': {
    title: 'Pre-Flight & Validation',
    subtitle: 'Catch mechanical GST, serial, HSN & tax-head errors before sending or filing.',
  },
  reconcile: {
    title: 'Reconcile & Aging',
    subtitle: 'Compare registers against GSTR-2B/IMS and track ITC & Sec 43B(h) deadlines.',
  },
  paperwork: {
    title: 'Everyday Paperwork',
    subtitle: 'Clean CSVs, generate invoice PDFs, redact bills, and compute Sec 16 interest.',
  },
};

export const TOOLS: ToolDefinition[] = [
  {
    id: 'T01',
    slug: '/tools/gstin-inspector/',
    name: 'Batch GSTIN Inspector',
    shortName: 'GSTIN Inspector',
    description:
      'Paste a list or drop CSV/XLSX to verify 15-char shape, state codes (incl. 26, 38, 97, 99), PAN entity type, Mod-36 checksum, and duplicates.',
    cluster: 'pre-flight',
    status: 'live',
    badge: 'Mod-36 · Batch',
    keywords: ['gstin', 'checksum', 'mod36', 'pan', 'state code', 'duplicate', 'verify'],
  },
  {
    id: 'T02',
    slug: '/tools/sales-linter/',
    name: 'Sales Register Pre-Flight Linter',
    shortName: 'Sales Linter',
    description:
      'Drop Excel/CSV to check Rule 46 fields, invoice serials & gaps, Place of Supply vs CGST/SGST/IGST head, HSN length, and tax math.',
    cluster: 'pre-flight',
    status: 'live',
    badge: 'Rule 46 · PoS',
    keywords: ['sales', 'register', 'rule 46', 'hsn', 'igst', 'cgst', 'sgst', 'serial', 'lint', 'excel'],
  },
  {
    id: 'T04',
    slug: '/tools/gst-calculator/',
    name: 'GST Split & Multi-Line Calculator',
    shortName: 'GST Calculator',
    description:
      'Exact integer-paisa calculator for inclusive/exclusive pricing, discounts, cess, intra/inter-state split, and Indian rupee words.',
    cluster: 'pre-flight',
    status: 'live',
    badge: 'Exact paisa',
    keywords: ['calculator', 'gst', 'split', 'inclusive', 'exclusive', 'cgst', 'sgst', 'igst', 'words'],
  },
  {
    id: 'T03',
    slug: '/tools/hsn-lookup/',
    name: 'Offline HSN / SAC Lookup',
    shortName: 'HSN / SAC',
    description: 'Instant local search across 22,470 CBIC-derived HSN/SAC codes (or import your own newer file).',
    cluster: 'pre-flight',
    status: 'live',
    badge: '22.4k Codes',
    keywords: ['hsn', 'sac', 'cbic', 'rate', 'lookup'],
  },
  {
    id: 'T05',
    slug: '/tools/gstr2b-ims-diff/',
    name: 'Purchase Register ↔ GSTR-2B / IMS Diff',
    shortName: '2B / IMS Diff',
    description:
      'Normalize messy invoice numbers, match Books vs GST portal JSON/Excel, spot deemed-acceptance risk, and export an action sheet.',
    cluster: 'reconcile',
    status: 'live',
    badge: '3-Pass Diff',
    keywords: ['gstr2b', '2b', 'ims', 'reconcile', 'diff', 'purchase register', 'accept', 'reject', 'pending'],
  },
  {
    id: 'T06',
    slug: '/tools/itc-aging/',
    name: '180-Day ITC & Sec 43B(h) Aging Checker',
    shortName: 'ITC & 43B(h)',
    description:
      'Flag unpaid invoices approaching 180-day ITC reversal or 15/45-day MSME disallowance before March 31.',
    cluster: 'reconcile',
    status: 'live',
    badge: 'Rule 37 · 43B(h)',
    keywords: ['180 day', 'itc', 'reversal', '43b', '43bh', 'msme', '45 day', 'aging', 'march 31'],
  },
  {
    id: 'T07',
    slug: '/tools/json-viewer/',
    name: 'GSTR-1 / GSTR-3B JSON Viewer',
    shortName: 'JSON Viewer',
    description: 'Convert unreadable GST portal JSON into flat tables, summary totals, and Excel/CSV export.',
    cluster: 'reconcile',
    status: 'live',
    badge: 'GSTR-1/2B/3B',
    keywords: ['gstr1', 'gstr3b', 'json', 'viewer', 'excel'],
  },
  {
    id: 'T08',
    slug: '/tools/invoice-pdf-pack/',
    name: 'Excel/CSV → Batch GST Invoice PDF Pack',
    shortName: 'Batch PDF Pack',
    description: 'Render clean A4 GST PDFs locally into a ZIP (optional UPI QR) and generate wa.me share links.',
    cluster: 'paperwork',
    status: 'live',
    badge: 'PDF · ZIP · UPI',
    keywords: ['pdf', 'batch', 'zip', 'whatsapp', 'wa.me', 'upi', 'qr', 'invoice'],
  },
  {
    id: 'T09',
    slug: '/tools/pdf-toolkit/',
    name: 'Invoice PDF Toolkit',
    shortName: 'PDF Toolkit',
    description: 'Merge, rotate, watermark, and destructively redact invoice PDFs inside browser RAM.',
    cluster: 'paperwork',
    status: 'live',
    badge: 'True Redact',
    keywords: ['pdf', 'merge', 'split', 'watermark', 'redact'],
  },
  {
    id: 'T10',
    slug: '/tools/csv-normalizer/',
    name: 'Tally / Zoho / Excel Column Normalizer',
    shortName: 'CSV Normalizer',
    description: 'Strip header noise, normalize Indian dates & comma numbers, deduplicate rows, and export clean CSV/XLSX.',
    cluster: 'paperwork',
    status: 'live',
    badge: 'Clean · Dedupe',
    keywords: ['tally', 'zoho', 'clean', 'normalize', 'csv', 'excel', 'dates'],
  },
  {
    id: 'T11',
    slug: '/tools/msmed-interest/',
    name: 'MSMED Sec 16 Interest & Reminder',
    shortName: 'Sec 16 Interest',
    description: 'Monthly-rest compounding at 3× editable RBI Bank Rate (default 6.25% → 18.75% p.a.) + EN/HI reminders.',
    cluster: 'paperwork',
    status: 'live',
    badge: 'Sec 16 · EN/HI',
    keywords: ['msmed', 'interest', 'sec 16', 'rbi', 'late payment', 'reminder'],
  },
  {
    id: 'T12',
    slug: '/tools/payment-audit/',
    name: 'Bank Statement ↔ Paid Invoice Audit',
    shortName: 'Payment Audit',
    description:
      'Audit invoices marked Paid against HDFC/ICICI/SBI/Axis bank CSV/XLSX — catch missing credits, bounces/reversals & TDS-adjusted matches.',
    cluster: 'reconcile',
    status: 'live',
    badge: 'Bank · TDS · Rev',
    keywords: ['bank', 'paid', 'hdfc', 'icici', 'sbi', 'axis', 'utr', 'upi', 'tds', 'reversal', 'bounce', 'audit'],
  },
];
