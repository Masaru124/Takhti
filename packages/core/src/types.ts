/**
 * Canonical data model for @takhti/core.
 * Zero-DOM, pure TypeScript. All money in integer paisa, all dates in YYYY-MM-DD.
 */

/** Integer paisa (100 = ₹1.00). Never use raw float rupees for arithmetic. */
export type Paisa = number;

/** Calendar date string in YYYY-MM-DD format (no timezone drift). */
export type IsoDate = string;

/** Basis points (e.g. 18% = 1800, 6.25% = 625). */
export type Bps = number;

export type Severity = 'error' | 'warning' | 'info';

export type DocType = 'INV' | 'CRN' | 'DRN' | 'BOS';

export type SupplyType = 'B2B' | 'B2C' | 'EXPORT' | 'SEZ' | 'DEEMED_EXPORT' | 'UNKNOWN';

export type TurnoverTier = 'UP_TO_5CR' | 'ABOVE_5CR';

export type ImsAction = 'A' | 'R' | 'P' | 'NONE';

export type UdyamClass = 'MICRO' | 'SMALL' | 'MEDIUM' | 'UNKNOWN';

export interface TaxBreakdown {
  taxableValue: Paisa;
  igst: Paisa;
  cgst: Paisa;
  sgst: Paisa;
  cess: Paisa;
  totalTax: Paisa;
  invoiceValue: Paisa;
}

export interface Finding {
  ruleId: string;
  severity: Severity;
  rowIndex: number;
  sourceRowNumber?: number;
  field?: string;
  message: string;
  suggestion?: string;
  citation?: string;
  value?: string;
}

export interface GstinInspection {
  rowIndex: number;
  raw: string;
  normalized: string;
  isValidFormat: boolean;
  isValidChecksum: boolean;
  stateCode: string | null;
  stateName: string | null;
  pan: string | null;
  entityTypeCode: string | null;
  entityTypeLabel: string | null;
  entityNumberChar: string | null;
  defaultChar: string | null;
  expectedChecksum: string | null;
  actualChecksum: string | null;
  isDuplicate: boolean;
  findings: Finding[];
}

export interface SalesInvoiceRecord {
  rowIndex: number;
  sourceRowNumber: number;
  invoiceNumber: string;
  invoiceDate: IsoDate | null;
  docType: DocType;
  supplyType: SupplyType;
  supplierGstin: string | null;
  supplierStateCode: string | null;
  recipientGstin: string | null;
  recipientName: string | null;
  recipientAddress: string | null;
  placeOfSupplyStateCode: string | null;
  reverseCharge: boolean | null;
  hsnOrSac: string | null;
  description: string | null;
  quantity: number | null;
  uqc: string | null;
  rateBps: Bps | null;
  amounts: TaxBreakdown;
  tcsAmount?: Paisa; // Optional Income Tax or GST Sec 52 TCS
  irnPresent: boolean | null;
}

export interface SalesLintOptions {
  supplierGstin?: string;
  supplierStateCode?: string;
  turnoverTier: TurnoverTier;
  financialYearStartYear: number; // e.g. 2026 means FY 2026-27
  amountTolerancePaisa?: Paisa; // default 100 (₹1.00)
  lineItemMode?: boolean; // true = multiple rows per invoice number allowed
  ecommerceTcsMode?: boolean; // true = check GST Sec 52 (0.5% w.e.f. 2024-07-10)
}

export interface SalesLintSummary {
  totalRows: number;
  uniqueInvoices: number;
  errorCount: number;
  warningCount: number;
  infoCount: number;
  totalTaxablePaisa: Paisa;
  totalIgstPaisa: Paisa;
  totalCgstPaisa: Paisa;
  totalSgstPaisa: Paisa;
  totalCessPaisa: Paisa;
  totalInvoiceValuePaisa: Paisa;
}

export interface SalesLintResult {
  summary: SalesLintSummary;
  findings: Finding[];
  findingsByRow: Record<number, Finding[]>;
  penaltyStatuteNote: string;
}

export interface RuleMeta {
  id: string;
  title: string;
  defaultSeverity: Severity;
  citation: string;
  tool: string;
}

export interface HeaderDetectionResult {
  headerRowIndex: number;
  headers: string[];
  dataRows: string[][];
}

export interface CanonicalInwardDoc {
  id: string;
  source: 'BOOKS' | 'GSTR2B' | 'IMS';
  sourceRowNumber?: number;
  supplierGstin: string;
  supplierName: string | null;
  docType: DocType;
  docNumber: string;
  normalizedDocNumber: string;
  docDate: IsoDate | null;
  reverseCharge: boolean;
  itcAvailable: 'Y' | 'N' | 'UNKNOWN';
  itcReason?: string;
  amounts: TaxBreakdown;
  filingPeriod?: string;
  supplierFilingDate?: IsoDate | null;
  originalDocNumber?: string;
  isAmendment?: boolean;
  currentImsAction?: ImsAction;
  priorOriginalRejected?: boolean;
}

export type ReconcileBucket =
  | 'MATCHED'
  | 'MATCHED_TOLERANCE'
  | 'VALUE_MISMATCH'
  | 'TAX_HEAD_MISMATCH'
  | 'MISSING_IN_BOOKS'
  | 'MISSING_IN_PORTAL'
  | 'AMBIGUOUS_OR_DUPLICATE';

export interface ReconcileMatchPair {
  bucket: ReconcileBucket;
  matchPass: 'EXACT' | 'NORMALIZED_KEY' | 'TOLERANT_VALUE_DATE' | 'NONE';
  booksDoc: CanonicalInwardDoc | null;
  portalDoc: CanonicalInwardDoc | null;
  deltas: {
    taxableValue: Paisa;
    igst: Paisa;
    cgst: Paisa;
    sgst: Paisa;
    cess: Paisa;
    totalTax: Paisa;
    invoiceValue: Paisa;
  } | null;
  suggestedImsAction: ImsAction | null;
  imsNotes: string[];
  findings: Finding[];
}

export interface ReconcileConfig {
  amountTolerancePaisa: Paisa;
  dateToleranceDays: number;
  ignoreLeadingZeros: boolean;
  stripFinancialYearPrefix: boolean;
}

export interface ReconcileSummary {
  totalBooksDocs: number;
  totalPortalDocs: number;
  bucketCounts: Record<ReconcileBucket, number>;
  booksTaxTotalPaisa: Paisa;
  portalTaxTotalPaisa: Paisa;
  taxDeltaPaisa: Paisa;
}

export interface PayableRecord {
  rowIndex: number;
  sourceRowNumber: number;
  supplierName: string;
  supplierGstin: string | null;
  invoiceNumber: string;
  invoiceDate: IsoDate | null;
  acceptanceDate: IsoDate | null;
  agreedDueDays: number | null;
  hasWrittenAgreement: boolean;
  paidDate: IsoDate | null;
  amountUnpaid: Paisa;
  itcClaimed: Paisa;
  udyamClass: UdyamClass;
}

export interface AgingResult {
  record: PayableRecord;
  daysSinceInvoice: number | null;
  daysSinceAcceptance: number | null;
  itc180Status: 'OK' | 'APPROACHING' | 'OVERDUE_REVERSAL_DUE' | 'PAID' | 'UNKNOWN';
  itc180DueDate: IsoDate | null;
  sec43bhStatus: 'NOT_APPLICABLE' | 'OK' | 'APPROACHING' | 'OVERDUE' | 'DISALLOWED_MAR31' | 'PAID' | 'CHECK_UDYAM';
  sec43bhDueDate: IsoDate | null;
  findings: Finding[];
}

export interface MsmedScheduleRow {
  periodStart: IsoDate;
  periodEnd: IsoDate;
  days: number;
  openingPaisa: Paisa;
  interestPaisa: Paisa;
  closingPaisa: Paisa;
}

export interface BankTxn {
  id: string;
  sourceRowNumber: number;
  date: IsoDate | null;
  narration: string;
  refNo: string;
  extractedRefs: string[]; // UTR / 12-digit UPI or IMPS RRN tokens
  debitPaisa: Paisa;
  creditPaisa: Paisa;
  isReversalKeyword: boolean;
  isReversedPair: boolean;
}

export interface PaidInvoiceRecord {
  id: string;
  sourceRowNumber: number;
  invoiceNumber: string;
  customerName: string;
  invoiceDate: IsoDate | null;
  markedPaidDate: IsoDate | null;
  referenceHint: string;
  taxableValuePaisa: Paisa;
  invoiceValuePaisa: Paisa;
}

export type PaymentAuditBucket =
  | 'CONFIRMED_EXACT'
  | 'CONFIRMED_REF'
  | 'CONFIRMED_TDS_ADJUSTED'
  | 'BANK_REVERSAL_SUSPECTED'
  | 'PARTIAL_OR_UNLINKED'
  | 'DUPLICATE_CREDIT'
  | 'NO_BANK_CREDIT_FOUND';

export interface PaymentAuditResult {
  invoice: PaidInvoiceRecord;
  bucket: PaymentAuditBucket;
  matchedTxn: BankTxn | null;
  impliedTdsBps: number | null;
  impliedTdsPaisa: Paisa | null;
  deltaPaisa: Paisa | null;
  findings: Finding[];
}

export interface PaymentAuditSummary {
  totalInvoices: number;
  confirmedCount: number;
  tdsAdjustedCount: number;
  missingCreditCount: number;
  reversalCount: number;
  unverifiedAmountPaisa: Paisa;
}

export interface TakhtiImsPendingSnapshotItem {
  supplierGstin: string;
  docType: DocType;
  docNumber: string;
  normalizedDocNumber: string;
  docDate: IsoDate | null;
  invoiceValuePaisa: Paisa;
  totalTaxPaisa: Paisa;
  firstPendingPeriod: string; // YYYY-MM
  monthsPending: number;
}

export interface TakhtiImsPendingSnapshot {
  schemaVersion: 1;
  recipientGstin: string | null;
  snapshotPeriod: string; // YYYY-MM
  exportedAt: IsoDate;
  items: TakhtiImsPendingSnapshotItem[];
}

export interface RolloverEvaluation {
  crossClientMismatch: boolean;
  periodDiffMonths: number;
  overdueCreditNotes: TakhtiImsPendingSnapshotItem[];
  agedPendingItems: TakhtiImsPendingSnapshotItem[];
  resolvedSincePrior: TakhtiImsPendingSnapshotItem[];
  findings: Finding[];
}
