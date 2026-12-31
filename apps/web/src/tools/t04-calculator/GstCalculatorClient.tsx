'use client';

import { useMemo, useState } from 'react';
import { Plus, Trash2, Copy, Check, Download } from 'lucide-react';
import {
  computeTaxPaisa,
  formatInr,
  getStateOptions,
  paisaToIndianWords,
  parseRupeesToPaisa,
  roundHalfUpDiv,
  splitCgstSgst,
} from '@takhti/core';
import { exportSafeCsv } from '@/lib/spreadsheet';

interface CalcLine {
  id: string;
  description: string;
  qty: string;
  unitPrice: string;
  discountPct: string;
  gstRateBps: number;
  cessBps: number;
}

const RATES = [
  { label: '0%', bps: 0 },
  { label: '0.25%', bps: 25 },
  { label: '3%', bps: 300 },
  { label: '5%', bps: 500 },
  { label: '12%', bps: 1200 },
  { label: '18%', bps: 1800 },
  { label: '28%', bps: 2800 },
];

export function GstCalculatorClient() {
  const states = useMemo(() => getStateOptions(), []);
  const [supplierState, setSupplierState] = useState('27');
  const [posState, setPosState] = useState('27');
  const [mode, setMode] = useState<'exclusive' | 'inclusive'>('exclusive');
  const [copied, setCopied] = useState(false);
  const [lines, setLines] = useState<CalcLine[]>([
    {
      id: '1',
      description: 'Web development retainer',
      qty: '1',
      unitPrice: '25000',
      discountPct: '0',
      gstRateBps: 1800,
      cessBps: 0,
    },
  ]);

  const isInterState = supplierState !== posState;

  const computed = useMemo(() => {
    const rows = lines.map((line) => {
      const qtyNum = Number(line.qty);
      const qtyValid = Number.isFinite(qtyNum) && qtyNum >= 0 ? qtyNum : 0;
      const priceParsed = parseRupeesToPaisa(line.unitPrice).paisa ?? 0;
      const grossPaisa = Math.round(qtyValid * priceParsed);
      const discPct = Math.max(0, Math.min(100, Number(line.discountPct) || 0));
      const discPaisa = roundHalfUpDiv(grossPaisa * Math.round(discPct * 100), 10_000);
      const afterDisc = grossPaisa - discPaisa;

      const totalRateBps = line.gstRateBps + line.cessBps;
      let taxable = afterDisc;
      let gstPaisa = 0;
      let cessPaisa = 0;

      if (mode === 'exclusive') {
        gstPaisa = computeTaxPaisa(taxable, line.gstRateBps);
        cessPaisa = computeTaxPaisa(taxable, line.cessBps);
      } else {
        taxable = roundHalfUpDiv(afterDisc * 10_000, 10_000 + totalRateBps);
        gstPaisa = computeTaxPaisa(taxable, line.gstRateBps);
        cessPaisa = afterDisc - taxable - gstPaisa;
        if (line.cessBps === 0) {
          gstPaisa = afterDisc - taxable;
          cessPaisa = 0;
        }
      }

      const igst = isInterState ? gstPaisa : 0;
      const split = isInterState ? { cgst: 0, sgst: 0 } : splitCgstSgst(gstPaisa);
      const lineTotal = taxable + igst + split.cgst + split.sgst + cessPaisa;

      return { line, taxable, igst, cgst: split.cgst, sgst: split.sgst, cess: cessPaisa, lineTotal };
    });

    const totals = rows.reduce(
      (acc, r) => ({
        taxable: acc.taxable + r.taxable,
        igst: acc.igst + r.igst,
        cgst: acc.cgst + r.cgst,
        sgst: acc.sgst + r.sgst,
        cess: acc.cess + r.cess,
        total: acc.total + r.lineTotal,
      }),
      { taxable: 0, igst: 0, cgst: 0, sgst: 0, cess: 0, total: 0 },
    );

    return { rows, totals };
  }, [lines, mode, isInterState]);

  const updateLine = (id: string, patch: Partial<CalcLine>) => {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${prev.length}`,
        description: '',
        qty: '1',
        unitPrice: '0',
        discountPct: '0',
        gstRateBps: 1800,
        cessBps: 0,
      },
    ]);
  };

  const copySummary = async () => {
    const t = computed.totals;
    const summary = [
      `Taxable: ${formatInr(t.taxable)}`,
      isInterState
        ? `IGST: ${formatInr(t.igst)}`
        : `CGST: ${formatInr(t.cgst)} | SGST: ${formatInr(t.sgst)}`,
      t.cess > 0 ? `Cess: ${formatInr(t.cess)}` : null,
      `Grand Total: ${formatInr(t.total)}`,
      paisaToIndianWords(t.total),
    ]
      .filter(Boolean)
      .join('\n');
    await navigator.clipboard.writeText(summary);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const exportCsv = () => {
    exportSafeCsv(
      'takhti-gst-calculation.csv',
      ['Description', 'Qty', 'Unit Price (₹)', 'Discount %', 'GST %', 'Taxable (₹)', 'IGST (₹)', 'CGST (₹)', 'SGST (₹)', 'Cess (₹)', 'Total (₹)'],
      computed.rows.map((r) => [
        r.line.description,
        r.line.qty,
        r.line.unitPrice,
        r.line.discountPct,
        r.line.gstRateBps / 100,
        (r.taxable / 100).toFixed(2),
        (r.igst / 100).toFixed(2),
        (r.cgst / 100).toFixed(2),
        (r.sgst / 100).toFixed(2),
        (r.cess / 100).toFixed(2),
        (r.lineTotal / 100).toFixed(2),
      ]),
    );
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-rule bg-surface p-4 sm:grid-cols-3">
        <label className="space-y-1 text-xs">
          <span className="font-medium text-ink-secondary">Supplier State</span>
          <select
            value={supplierState}
            onChange={(e) => setSupplierState(e.target.value)}
            className="w-full rounded-lg border border-rule bg-paper px-2.5 py-2 text-xs text-ink outline-none focus:border-brass"
          >
            {states.map((s) => (
              <option key={s.code} value={s.code}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-xs">
          <span className="font-medium text-ink-secondary">Place of Supply</span>
          <select
            value={posState}
            onChange={(e) => setPosState(e.target.value)}
            className="w-full rounded-lg border border-rule bg-paper px-2.5 py-2 text-xs text-ink outline-none focus:border-brass"
          >
            {states.map((s) => (
              <option key={s.code} value={s.code}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>
        </label>

        <div className="space-y-1 text-xs">
          <span className="font-medium text-ink-secondary">Price Mode</span>
          <div className="grid grid-cols-2 rounded-lg border border-rule bg-paper p-0.5">
            <button
              type="button"
              onClick={() => setMode('exclusive')}
              className={`rounded-md py-1.5 font-medium transition ${
                mode === 'exclusive' ? 'bg-ink text-paper' : 'text-ink-secondary'
              }`}
            >
              Tax Exclusive
            </button>
            <button
              type="button"
              onClick={() => setMode('inclusive')}
              className={`rounded-md py-1.5 font-medium transition ${
                mode === 'inclusive' ? 'bg-ink text-paper' : 'text-ink-secondary'
              }`}
            >
              Tax Inclusive
            </button>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-rule bg-surface">
        <table className="w-full min-w-[780px] border-collapse text-left text-xs">
          <thead className="border-b border-rule bg-sunk/70 text-[11px] uppercase tracking-wider text-ink-secondary">
            <tr>
              <th className="px-3 py-2.5">Description</th>
              <th className="w-20 px-2 py-2.5">Qty</th>
              <th className="w-32 px-2 py-2.5">Unit Price (₹)</th>
              <th className="w-20 px-2 py-2.5">Disc %</th>
              <th className="w-24 px-2 py-2.5">GST Rate</th>
              <th className="w-24 px-2 py-2.5">Cess %</th>
              <th className="px-3 py-2.5 text-right">Taxable</th>
              <th className="px-3 py-2.5 text-right">Line Total</th>
              <th className="w-10 px-2 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-rule/70">
            {computed.rows.map(({ line, taxable, lineTotal }) => (
              <tr key={line.id}>
                <td className="px-3 py-2">
                  <input
                    type="text"
                    value={line.description}
                    onChange={(e) => updateLine(line.id, { description: e.target.value })}
                    placeholder="Item or service"
                    className="w-full rounded border border-rule bg-paper px-2 py-1 text-xs outline-none focus:border-brass"
                  />
                </td>
                <td className="px-2 py-2">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={line.qty}
                    onChange={(e) => updateLine(line.id, { qty: e.target.value })}
                    className="w-full rounded border border-rule bg-paper px-2 py-1 font-mono-data text-xs outline-none focus:border-brass"
                  />
                </td>
                <td className="px-2 py-2">
                  <input
                    type="text"
                    value={line.unitPrice}
                    onChange={(e) => updateLine(line.id, { unitPrice: e.target.value })}
                    className="w-full rounded border border-rule bg-paper px-2 py-1 font-mono-data text-xs outline-none focus:border-brass"
                  />
                </td>
                <td className="px-2 py-2">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="any"
                    value={line.discountPct}
                    onChange={(e) => updateLine(line.id, { discountPct: e.target.value })}
                    className="w-full rounded border border-rule bg-paper px-2 py-1 font-mono-data text-xs outline-none focus:border-brass"
                  />
                </td>
                <td className="px-2 py-2">
                  <select
                    value={line.gstRateBps}
                    onChange={(e) => updateLine(line.id, { gstRateBps: Number(e.target.value) })}
                    className="w-full rounded border border-rule bg-paper px-1.5 py-1 font-mono-data text-xs outline-none focus:border-brass"
                  >
                    {RATES.map((r) => (
                      <option key={r.bps} value={r.bps}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-2 py-2">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={line.cessBps / 100}
                    onChange={(e) =>
                      updateLine(line.id, { cessBps: Math.round((Number(e.target.value) || 0) * 100) })
                    }
                    className="w-full rounded border border-rule bg-paper px-2 py-1 font-mono-data text-xs outline-none focus:border-brass"
                  />
                </td>
                <td className="px-3 py-2 text-right font-mono-data text-ink-secondary">
                  {formatInr(taxable)}
                </td>
                <td className="px-3 py-2 text-right font-mono-data font-medium text-ink">
                  {formatInr(lineTotal)}
                </td>
                <td className="px-2 py-2 text-right">
                  {lines.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((l) => l.id !== line.id))}
                      className="rounded p-1 text-ink-muted hover:bg-sunk hover:text-vermilion"
                      aria-label="Remove line"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <button
          type="button"
          onClick={addLine}
          className="inline-flex items-center gap-1.5 self-start rounded-lg border border-rule bg-surface px-3.5 py-2 text-xs font-medium text-ink hover:border-brass"
        >
          <Plus className="h-3.5 w-3.5" />
          Add line item
        </button>

        <div className="w-full max-w-md space-y-3 rounded-xl border border-rule bg-surface p-5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-ink-secondary">Supply Head</span>
            <span className="rounded-full bg-sunk px-2 py-0.5 font-mono-data text-[11px] font-medium">
              {isInterState ? 'Inter-State (IGST)' : 'Intra-State (CGST + SGST)'}
            </span>
          </div>
          <dl className="space-y-1.5 border-t border-rule pt-3 text-xs">
            <div className="flex justify-between">
              <dt className="text-ink-secondary">Taxable Value</dt>
              <dd className="font-mono-data text-ink">{formatInr(computed.totals.taxable)}</dd>
            </div>
            {isInterState ? (
              <div className="flex justify-between">
                <dt className="text-ink-secondary">IGST</dt>
                <dd className="font-mono-data text-ink">{formatInr(computed.totals.igst)}</dd>
              </div>
            ) : (
              <>
                <div className="flex justify-between">
                  <dt className="text-ink-secondary">CGST</dt>
                  <dd className="font-mono-data text-ink">{formatInr(computed.totals.cgst)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-ink-secondary">SGST / UTGST</dt>
                  <dd className="font-mono-data text-ink">{formatInr(computed.totals.sgst)}</dd>
                </div>
              </>
            )}
            {computed.totals.cess > 0 && (
              <div className="flex justify-between">
                <dt className="text-ink-secondary">Cess</dt>
                <dd className="font-mono-data text-ink">{formatInr(computed.totals.cess)}</dd>
              </div>
            )}
            <div className="flex justify-between border-t border-rule pt-2 text-sm font-semibold">
              <dt>Grand Total</dt>
              <dd className="font-mono-data">{formatInr(computed.totals.total)}</dd>
            </div>
          </dl>
          <p className="rounded-md bg-paper px-2.5 py-1.5 text-[11px] leading-snug text-ink-secondary">
            {paisaToIndianWords(computed.totals.total)}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={copySummary}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-ink px-3 py-2 text-xs font-medium text-paper hover:opacity-90"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy summary'}
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rule bg-paper px-3 py-2 text-xs font-medium text-ink hover:border-brass"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
