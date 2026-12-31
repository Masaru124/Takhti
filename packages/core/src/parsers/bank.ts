import { parseIndianDate } from './dates.js';
import { parseRupeesToPaisa } from '../money.js';
import { autoMapColumns, detectHeaderRow, type ColumnAliasSpec } from './headers.js';
import type { BankTxn } from '../types.js';

export const BANK_COLUMN_SPECS: ColumnAliasSpec[] = [
  { key: 'date', label: 'Transaction Date', required: true, aliases: ['txn date', 'tran date', 'transaction date', 'date', 'value dt', 'value date'] },
  { key: 'narration', label: 'Narration / Particulars', required: true, aliases: ['narration', 'particulars', 'description', 'remarks', 'details'] },
  { key: 'refNo', label: 'Chq / Ref / UTR', aliases: ['chq ref no', 'ref no cheque no', 'chq no ref', 'utr', 'ref no', 'reference', 'cheque number'] },
  { key: 'debit', label: 'Withdrawal / Debit', aliases: ['withdrawal amt', 'withdrawal dr', 'withdrawal', 'debit amt', 'debit', 'dr amount'] },
  { key: 'credit', label: 'Deposit / Credit', aliases: ['deposit amt', 'deposit cr', 'deposit', 'credit amt', 'credit', 'cr amount'] },
  { key: 'amount', label: 'Signed Amount (Optional)', aliases: ['amount', 'txn amount', 'net amount'] },
  { key: 'drCr', label: 'Dr/Cr Indicator', aliases: ['dr cr', 'type', 'cr dr'] },
];

export const PAID_INVOICE_COLUMN_SPECS: ColumnAliasSpec[] = [
  { key: 'invoiceNumber', label: 'Invoice Number', required: true, aliases: ['invoice number', 'invoice no', 'inv no', 'bill no', 'voucher no', 'doc no'] },
  { key: 'customerName', label: 'Customer Name', aliases: ['customer name', 'party name', 'buyer name', 'client', 'particulars'] },
  { key: 'invoiceDate', label: 'Invoice Date', aliases: ['invoice date', 'inv date', 'bill date', 'date'] },
  { key: 'markedPaidDate', label: 'Marked Paid Date', aliases: ['paid date', 'payment date', 'marked paid date', 'receipt date', 'settled date'] },
  { key: 'referenceHint', label: 'UTR / Ref / Cheque Hint', aliases: ['utr', 'ref no', 'reference', 'transaction id', 'payment ref', 'rrn', 'cheque no'] },
  { key: 'taxableValue', label: 'Taxable Value', aliases: ['taxable value', 'taxable amount', 'taxable', 'subtotal'] },
  { key: 'invoiceValue', label: 'Invoice Value (Total)', required: true, aliases: ['invoice value', 'total invoice value', 'amount paid', 'paid amount', 'grand total', 'invoice total', 'total'] },
];

const REVERSAL_REGEX = /\b(REV|REVERSAL|REVERSED|BOUNCE|BOUNCED|CHQ\s*RET|RETURN|RETURNED|RET|FAILED|REJECTED|DISHONOUR|DISHONORED|UNPAID)\b/i;

/** Extracts 12-digit UPI/IMPS RRN and alphanumeric NEFT/RTGS UTR tokens from bank narration strings. */
export function extractBankRefs(narration: string, refNo: string): string[] {
  const combined = `${refNo} ${narration}`.toUpperCase();
  const refs = new Set<string>();

  // 12-digit UPI/IMPS RRN numbers
  for (const m of combined.matchAll(/\b\d{12}\b/g)) {
    refs.add(m[0]);
  }
  // Common NEFT/RTGS UTR patterns (4+ letters followed by 10+ digits, or 16-22 alphanumeric starting with bank prefix)
  for (const m of combined.matchAll(/\b[A-Z]{4}[A-Z0-9]{10,18}\b/g)) {
    // Require at least 6 digits so normal English words never match
    if ((m[0].match(/\d/g) ?? []).length >= 6) refs.add(m[0]);
  }
  // Clean explicit ref column value if non-trivial
  const cleanRef = refNo.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleanRef.length >= 6 && !/^0+$/.test(cleanRef)) {
    refs.add(cleanRef);
  }
  return Array.from(refs);
}

function daysBetween(a: string | null, b: string | null): number | null {
  if (!a || !b) return null;
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  return Math.round(
    (Date.UTC(ay ?? 0, (am ?? 1) - 1, ad ?? 1) - Date.UTC(by ?? 0, (bm ?? 1) - 1, bd ?? 1)) / 86_400_000,
  );
}

/**
 * Parses Indian bank statement CSV/XLSX rows (HDFC/ICICI/SBI/Axis/Generic) and flags reversals.
 */
export function parseBankStatementRows(rows: string[][]): { txns: BankTxn[]; bankHint: string } {
  const detected = detectHeaderRow(rows);
  const map = autoMapColumns(detected.headers, BANK_COLUMN_SPECS);
  const missing = ['date', 'narration'].filter((k) => !map[k]);
  if (missing.length > 0 || (!map.credit && !map.amount)) {
    throw new Error(
      `Could not detect required bank statement columns (need Date, Narration, and Deposit/Credit or Amount). Detected: ${detected.headers.slice(0, 8).join(', ')}`,
    );
  }

  const hdrLower = detected.headers.join(' ').toLowerCase();
  const bankHint = hdrLower.includes('narration') && hdrLower.includes('withdrawal amt')
    ? 'HDFC-style'
    : hdrLower.includes('particulars') && hdrLower.includes('deposit')
      ? 'ICICI-style'
      : hdrLower.includes('txn date') && hdrLower.includes('description')
        ? 'SBI-style'
        : hdrLower.includes('tran date')
          ? 'Axis-style'
          : 'Generic Bank CSV/XLSX';

  const idx = (k: string) => (map[k] ? detected.headers.indexOf(map[k]!) : -1);
  const get = (cells: string[], k: string) => {
    const i = idx(k);
    return i >= 0 ? (cells[i] ?? '').trim() : '';
  };

  const txns: BankTxn[] = detected.dataRows
    .map((cells, offset) => {
      const narration = get(cells, 'narration');
      const refNo = get(cells, 'refNo');
      let debitPaisa = 0;
      let creditPaisa = 0;

      if (map.credit || map.debit) {
        creditPaisa = Math.abs(parseRupeesToPaisa(get(cells, 'credit')).paisa ?? 0);
        debitPaisa = Math.abs(parseRupeesToPaisa(get(cells, 'debit')).paisa ?? 0);
      } else if (map.amount) {
        const amt = parseRupeesToPaisa(get(cells, 'amount')).paisa ?? 0;
        const dc = get(cells, 'drCr').toUpperCase();
        if (dc.startsWith('DR') || amt < 0) debitPaisa = Math.abs(amt);
        else creditPaisa = Math.abs(amt);
      }

      return {
        id: `TXN-${offset + 1}`,
        sourceRowNumber: detected.headerRowIndex + 2 + offset,
        date: parseIndianDate(get(cells, 'date')),
        narration,
        refNo,
        extractedRefs: extractBankRefs(narration, refNo),
        debitPaisa,
        creditPaisa,
        isReversalKeyword: REVERSAL_REGEX.test(`${refNo} ${narration}`),
        isReversedPair: false,
      };
    })
    .filter((t) => t.creditPaisa > 0 || t.debitPaisa > 0);

  // Detect equal-amount Credit + Debit reversal pairs within ±7 days sharing ref token or reversal keyword
  for (const credit of txns) {
    if (credit.creditPaisa <= 0) continue;
    for (const debit of txns) {
      if (debit.debitPaisa !== credit.creditPaisa) continue;
      const dd = daysBetween(debit.date, credit.date);
      if (dd !== null && (dd < -1 || dd > 7)) continue;
      const sharedRef = credit.extractedRefs.some((r) => debit.extractedRefs.includes(r));
      if (sharedRef || debit.isReversalKeyword) {
        credit.isReversedPair = true;
        debit.isReversedPair = true;
        break;
      }
    }
  }

  return { txns, bankHint };
}
