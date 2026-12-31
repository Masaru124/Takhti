'use client';

import { useMemo, useState } from 'react';
import { Copy, Check, Download } from 'lucide-react';
import {
  DEFAULT_RBI_BANK_RATE_BPS,
  computeMsmedSec16Interest,
  formatInr,
  parseRupeesToPaisa,
} from '@takhti/core';
import { exportSafeCsv } from '@/lib/spreadsheet';

export function MsmedInterestClient() {
  const [supplier, setSupplier] = useState('Your Enterprise Name');
  const [buyer, setBuyer] = useState('Client Pvt Ltd');
  const [invoiceNo, setInvoiceNo] = useState('INV/26-27/014');
  const [principalStr, setPrincipalStr] = useState('1,00,000.00');
  const [acceptanceDate, setAcceptanceDate] = useState('2026-06-01');
  const [hasAgreement, setHasAgreement] = useState(true);
  const [agreedDays, setAgreedDays] = useState(45);
  const [endDate, setEndDate] = useState('2026-12-31');
  const [rbiRatePct, setRbiRatePct] = useState(String(DEFAULT_RBI_BANK_RATE_BPS / 100));
  const [lang, setLang] = useState<'en' | 'hi'>('en');
  const [copied, setCopied] = useState(false);

  const calc = useMemo(() => {
    const principalPaisa = parseRupeesToPaisa(principalStr).paisa ?? 0;
    const rbiBps = Math.max(0, Math.round((Number(rbiRatePct) || 0) * 100));
    return computeMsmedSec16Interest({
      principalPaisa,
      acceptanceDate,
      hasWrittenAgreement: hasAgreement,
      agreedDueDays: agreedDays,
      endDate,
      rbiBankRateBps: rbiBps,
    });
  }, [principalStr, acceptanceDate, hasAgreement, agreedDays, endDate, rbiRatePct]);

  const reminderText = useMemo(() => {
    const principalFmt = formatInr(parseRupeesToPaisa(principalStr).paisa ?? 0);
    const interestFmt = formatInr(calc.totalInterestPaisa);
    const totalFmt = formatInr(calc.totalPayablePaisa);
    const rateStr = (calc.annualRateBps / 100).toFixed(2);
    if (lang === 'hi') {
      return `नमस्ते ${buyer} टीम,\n\nयह ${supplier} की ओर से इनवॉइस ${invoiceNo} के लंबित भुगतान (${principalFmt}) का विनम्र अनुस्मारक है, जो ${calc.dueDate} को देय था (${calc.overdueDays} दिन विलंबित)।\n\nMSMED अधिनियम की धारा 16 के अनुसार (RBI बैंक दर का 3 गुना = ${rateStr}% वार्षिक, मासिक चक्रवृद्धि), वर्तमान में अनुमानित ब्याज ${interestFmt} बनता है (कुल देय ${totalFmt})। कृपया शीघ्र भुगतान की तिथि साझा करें।\n\nधन्यवाद,\n${supplier}`;
    }
    return `Hi ${buyer} team,\n\nFriendly reminder regarding overdue invoice ${invoiceNo} from ${supplier} for ${principalFmt}, which fell due on ${calc.dueDate} (${calc.overdueDays} days overdue).\n\nUnder Section 16 of the MSMED Act (3× RBI Bank Rate = ${rateStr}% p.a., compounded monthly), indicative statutory interest as of ${endDate} is ${interestFmt} (total ${totalFmt}). Note also that overdue Micro/Small dues past March 31 risk disallowance under Section 43B(h) of the Income Tax Act.\n\nPlease share the expected payment date.\n\nRegards,\n${supplier}`;
  }, [lang, buyer, supplier, invoiceNo, principalStr, calc, endDate]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-rule bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1 text-xs"><span className="font-medium text-ink-secondary">Principal (₹)</span><input type="text" value={principalStr} onChange={(e) => setPrincipalStr(e.target.value)} className="w-full rounded-lg border border-rule bg-paper px-2.5 py-1.5 font-mono-data text-xs" /></label>
        <label className="space-y-1 text-xs"><span className="font-medium text-ink-secondary">Acceptance Date</span><input type="date" value={acceptanceDate} onChange={(e) => setAcceptanceDate(e.target.value)} className="w-full rounded-lg border border-rule bg-paper px-2.5 py-1.5 font-mono-data text-xs" /></label>
        <label className="space-y-1 text-xs"><span className="font-medium text-ink-secondary">Payment / As-of Date</span><input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full rounded-lg border border-rule bg-paper px-2.5 py-1.5 font-mono-data text-xs" /></label>
        <label className="space-y-1 text-xs"><span className="font-medium text-ink-secondary">RBI Bank Rate (%) — editable</span><input type="number" step="0.05" value={rbiRatePct} onChange={(e) => setRbiRatePct(e.target.value)} className="w-full rounded-lg border border-rule bg-paper px-2.5 py-1.5 font-mono-data text-xs" /></label>
        <label className="flex items-center gap-2 text-xs text-ink"><input type="checkbox" checked={hasAgreement} onChange={(e) => setHasAgreement(e.target.checked)} className="h-4 w-4 accent-ink" /> Written agreement (max 45d; else 15d)</label>
        {hasAgreement && (
          <label className="space-y-1 text-xs"><span className="font-medium text-ink-secondary">Agreed Days (≤45)</span><input type="number" min={1} max={45} value={agreedDays} onChange={(e) => setAgreedDays(Number(e.target.value))} className="w-full rounded-lg border border-rule bg-paper px-2.5 py-1.5 font-mono-data text-xs" /></label>
        )}
        <label className="space-y-1 text-xs"><span className="font-medium text-ink-secondary">Supplier Name</span><input type="text" value={supplier} onChange={(e) => setSupplier(e.target.value)} className="w-full rounded-lg border border-rule bg-paper px-2.5 py-1.5 text-xs" /></label>
        <label className="space-y-1 text-xs"><span className="font-medium text-ink-secondary">Buyer / Invoice #</span><div className="flex gap-1.5"><input type="text" value={buyer} onChange={(e) => setBuyer(e.target.value)} className="w-1/2 rounded-lg border border-rule bg-paper px-2 py-1.5 text-xs" /><input type="text" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} className="w-1/2 rounded-lg border border-rule bg-paper px-2 py-1.5 font-mono-data text-xs" /></div></label>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-rule bg-surface p-3.5"><div className="text-[11px] text-ink-secondary">Statutory Rate (3× RBI)</div><div className="mt-1 font-mono-data text-lg font-semibold">{(calc.annualRateBps / 100).toFixed(2)}% p.a.</div></div>
        <div className="rounded-xl border border-rule bg-surface p-3.5"><div className="text-[11px] text-ink-secondary">Due / Overdue Days</div><div className="mt-1 font-mono-data text-sm font-semibold">{calc.dueDate} ({calc.overdueDays}d)</div></div>
        <div className="rounded-xl border border-rule bg-surface p-3.5"><div className="text-[11px] text-vermilion">Sec 16 Interest</div><div className="mt-1 font-mono-data text-lg font-semibold text-vermilion">{formatInr(calc.totalInterestPaisa)}</div></div>
        <div className="rounded-xl border border-rule bg-surface p-3.5"><div className="text-[11px] text-ink-secondary">Total Payable</div><div className="mt-1 font-mono-data text-lg font-semibold">{formatInr(calc.totalPayablePaisa)}</div></div>
      </div>

      {calc.schedule.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">Monthly Compounding Schedule</h2>
            <button
              type="button"
              onClick={() =>
                exportSafeCsv(
                  'takhti-msmed-sec16.csv',
                  ['Start', 'End', 'Days', 'Opening ₹', 'Interest ₹', 'Closing ₹'],
                  calc.schedule.map((s) => [s.periodStart, s.periodEnd, s.days, (s.openingPaisa / 100).toFixed(2), (s.interestPaisa / 100).toFixed(2), (s.closingPaisa / 100).toFixed(2)]),
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-surface px-3 py-1.5 text-xs font-medium hover:border-brass"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-rule bg-surface">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-rule bg-sunk/70 text-[11px] uppercase text-ink-secondary">
                <tr><th className="px-3 py-2">Period</th><th className="px-3 py-2">Days</th><th className="px-3 py-2 text-right">Opening ₹</th><th className="px-3 py-2 text-right">Interest ₹</th><th className="px-3 py-2 text-right">Closing ₹</th></tr>
              </thead>
              <tbody className="divide-y divide-rule/70">
                {calc.schedule.map((s) => (
                  <tr key={s.periodStart}>
                    <td className="px-3 py-2 font-mono-data">{s.periodStart} → {s.periodEnd}</td>
                    <td className="px-3 py-2 font-mono-data">{s.days}</td>
                    <td className="px-3 py-2 text-right font-mono-data">{formatInr(s.openingPaisa)}</td>
                    <td className="px-3 py-2 text-right font-mono-data text-vermilion">{formatInr(s.interestPaisa)}</td>
                    <td className="px-3 py-2 text-right font-mono-data font-medium">{formatInr(s.closingPaisa)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="space-y-2 rounded-xl border border-rule bg-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1.5">
            <button type="button" onClick={() => setLang('en')} className={`rounded-full px-3 py-1 text-xs font-medium ${lang === 'en' ? 'bg-ink text-paper' : 'border border-rule bg-paper'}`}>English</button>
            <button type="button" onClick={() => setLang('hi')} className={`rounded-full px-3 py-1 text-xs font-medium ${lang === 'hi' ? 'bg-ink text-paper' : 'border border-rule bg-paper'}`}>हिन्दी</button>
          </div>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(reminderText);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-paper"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy reminder'}
          </button>
        </div>
        <textarea readOnly rows={7} value={reminderText} className="w-full rounded-lg border border-rule bg-paper p-3 text-xs leading-relaxed text-ink" />
      </section>
    </div>
  );
}
