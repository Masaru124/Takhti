export type ToolCluster = 'pre-flight' | 'reconcile' | 'paperwork';

export type ToolStatus = 'live' | 'phase-2' | 'phase-3';

export type ToolIconKey =
  | 'shield-check'
  | 'file-check'
  | 'calculator'
  | 'search'
  | 'git-compare'
  | 'calendar-clock'
  | 'braces'
  | 'banknote'
  | 'file-archive'
  | 'file-lock'
  | 'table'
  | 'percent';

export interface ToolDefinition {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  description: string;
  cluster: ToolCluster;
  status: ToolStatus;
  icon: ToolIconKey;
  keywords: string[];
}

export const CLUSTER_LABELS: Record<ToolCluster, { title: string; subtitle: string }> = {
  'pre-flight': {
    title: 'Pre-flight checks',
    subtitle: 'Catch GSTIN, serial, HSN, and tax-head mistakes before you send or file.',
  },
  reconcile: {
    title: 'Reconcile and aging',
    subtitle: 'Match registers against GSTR-2B, IMS, and bank statements, and track payment deadlines.',
  },
  paperwork: {
    title: 'Paperwork utilities',
    subtitle: 'Clean spreadsheets, create invoice PDFs, redact sensitive pages, and calculate Sec 16 interest.',
  },
};

export const TOOLS: ToolDefinition[] = [
  {
    id: 'T01',
    slug: '/tools/gstin-inspector/',
    name: 'Batch GSTIN Inspector',
    shortName: 'GSTIN Inspector',
    description: 'Verify 15-character structure, state codes, PAN entity type, Mod-36 checksum, and duplicates.',
    cluster: 'pre-flight',
    status: 'live',
    icon: 'shield-check',
    keywords: ['gstin', 'checksum', 'mod36', 'pan', 'state code', 'duplicate', 'verify'],
  },
  {
    id: 'T02',
    slug: '/tools/sales-linter/',
    name: 'Sales Register Linter',
    shortName: 'Sales Linter',
    description: 'Check Rule 46 fields, serial gaps, place of supply vs tax head, HSN length, RCM, and tax math.',
    cluster: 'pre-flight',
    status: 'live',
    icon: 'file-check',
    keywords: ['sales', 'register', 'rule 46', 'hsn', 'igst', 'cgst', 'sgst', 'serial', 'lint', 'excel', 'tcs', 'rcm'],
  },
  {
    id: 'T04',
    slug: '/tools/gst-calculator/',
    name: 'GST Split Calculator',
    shortName: 'GST Calculator',
    description: 'Exact integer-paisa calculator for inclusive or exclusive tax, discounts, cess, and rupee words.',
    cluster: 'pre-flight',
    status: 'live',
    icon: 'calculator',
    keywords: ['calculator', 'gst', 'split', 'inclusive', 'exclusive', 'cgst', 'sgst', 'igst', 'words'],
  },
  {
    id: 'T03',
    slug: '/tools/hsn-lookup/',
    name: 'HSN and SAC Lookup',
    shortName: 'HSN / SAC',
    description: 'Search 22,470 CBIC-derived HSN and SAC codes offline, or import your own CSV or XLSX file.',
    cluster: 'pre-flight',
    status: 'live',
    icon: 'search',
    keywords: ['hsn', 'sac', 'cbic', 'rate', 'lookup'],
  },
  {
    id: 'T05',
    slug: '/tools/gstr2b-ims-diff/',
    name: 'GSTR-2B and IMS Diff',
    shortName: '2B / IMS Diff',
    description: 'Match purchase registers against portal JSON, roll over pending snapshots, and flag deemed acceptance.',
    cluster: 'reconcile',
    status: 'live',
    icon: 'git-compare',
    keywords: ['gstr2b', '2b', 'ims', 'reconcile', 'diff', 'purchase register', 'accept', 'reject', 'pending'],
  },
  {
    id: 'T06',
    slug: '/tools/itc-aging/',
    name: '180-Day ITC and 43B(h) Checker',
    shortName: 'ITC & 43B(h)',
    description: 'Flag unpaid bills nearing 180-day ITC reversal or 15/45-day MSME disallowance before March 31.',
    cluster: 'reconcile',
    status: 'live',
    icon: 'calendar-clock',
    keywords: ['180 day', 'itc', 'reversal', '43b', '43bh', 'msme', '45 day', 'aging', 'march 31'],
  },
  {
    id: 'T07',
    slug: '/tools/json-viewer/',
    name: 'GSTR-1 and 3B JSON Viewer',
    shortName: 'JSON Viewer',
    description: 'Turn GST portal JSON exports into flat tables, totals, and safe CSV or Excel downloads.',
    cluster: 'reconcile',
    status: 'live',
    icon: 'braces',
    keywords: ['gstr1', 'gstr3b', 'json', 'viewer', 'excel'],
  },
  {
    id: 'T12',
    slug: '/tools/payment-audit/',
    name: 'Bank Statement Payment Audit',
    shortName: 'Payment Audit',
    description: 'Check paid invoices against HDFC, ICICI, SBI, or Axis statements for missing credits, reversals, and TDS.',
    cluster: 'reconcile',
    status: 'live',
    icon: 'banknote',
    keywords: ['bank', 'paid', 'hdfc', 'icici', 'sbi', 'axis', 'utr', 'upi', 'tds', 'reversal', 'bounce', 'audit'],
  },
  {
    id: 'T08',
    slug: '/tools/invoice-pdf-pack/',
    name: 'Batch Invoice PDF Pack',
    shortName: 'Batch PDF Pack',
    description: 'Generate A4 GST invoice PDFs into a ZIP archive with optional UPI QR codes and share links.',
    cluster: 'paperwork',
    status: 'live',
    icon: 'file-archive',
    keywords: ['pdf', 'batch', 'zip', 'whatsapp', 'wa.me', 'upi', 'qr', 'invoice'],
  },
  {
    id: 'T09',
    slug: '/tools/pdf-toolkit/',
    name: 'Invoice PDF Toolkit',
    shortName: 'PDF Toolkit',
    description: 'Watermark, merge, split, rotate, and destructively raster-redact PDFs in browser memory.',
    cluster: 'paperwork',
    status: 'live',
    icon: 'file-lock',
    keywords: ['pdf', 'merge', 'split', 'watermark', 'redact'],
  },
  {
    id: 'T10',
    slug: '/tools/csv-normalizer/',
    name: 'Spreadsheet Normalizer',
    shortName: 'CSV Normalizer',
    description: 'Strip header banners, standardize Indian dates and comma numbers, and drop duplicate rows.',
    cluster: 'paperwork',
    status: 'live',
    icon: 'table',
    keywords: ['tally', 'zoho', 'clean', 'normalize', 'csv', 'excel', 'dates'],
  },
  {
    id: 'T11',
    slug: '/tools/msmed-interest/',
    name: 'MSMED Sec 16 Interest',
    shortName: 'Sec 16 Interest',
    description: 'Monthly-rest compounding at 3× editable RBI Bank Rate (default 6.25% to 18.75% p.a.) with English and Hindi drafts.',
    cluster: 'paperwork',
    status: 'live',
    icon: 'percent',
    keywords: ['msmed', 'interest', 'sec 16', 'rbi', 'late payment', 'reminder'],
  },
];
