'use client';

import { useMemo, useState } from 'react';
import { Download, Sparkles } from 'lucide-react';
import { formatInr, parseRupeesToPaisa } from '@takhti/core';
import { FileDropzone } from '@/components/FileDropzone';
import { exportSafeCsv, exportSafeXlsx } from '@/lib/spreadsheet';

interface FlatJsonRow {
  section: string;
  ctin: string;
  name: string;
  docNumber: string;
  docDate: string;
  taxablePaisa: number;
  igstPaisa: number;
  cgstPaisa: number;
  sgstPaisa: number;
  cessPaisa: number;
  valuePaisa: number;
}

const SAMPLE_GSTR_JSON = {
  gstin: '27AAPFU0939F1ZV',
  fp: '052026',
  b2b: [
    {
      ctin: '29AACCD2222C1Z5',
      inv: [
        {
          inum: 'INV/26-27/101',
          idt: '05-05-2026',
          val: 59000,
          itms: [{ itm_det: { txval: 50000, iamt: 9000, camt: 0, samt: 0, csamt: 0 } }],
        },
      ],
    },
  ],
  data: undefined as unknown,
};

function p(v: unknown): number {
  return parseRupeesToPaisa(typeof v === 'number' || typeof v === 'string' ? v : 0).paisa ?? 0;
}

function flattenGstJson(root: Record<string, unknown>): {
  kind: string;
  rows: FlatJsonRow[];
  meta: string;
} {
  const rows: FlatJsonRow[] = [];
  const docdata = (root.data as Record<string, unknown> | undefined)?.docdata as
    | Record<string, unknown>
    | undefined;

  // GSTR-2B shape
  if (docdata) {
    for (const sec of ['b2b', 'b2ba', 'cdnr', 'cdnra'] as const) {
      const list = (docdata[sec] as Array<Record<string, unknown>> | undefined) ?? [];
      for (const sup of list) {
        const docs =
          (sup.inv as Array<Record<string, unknown>> | undefined) ??
          (sup.nt as Array<Record<string, unknown>> | undefined) ??
          [];
        for (const d of docs) {
          rows.push({
            section: sec.toUpperCase(),
            ctin: String(sup.ctin ?? ''),
            name: String(sup.trdnm ?? ''),
            docNumber: String(d.inum ?? d.ntnum ?? d.nt_num ?? ''),
            docDate: String(d.idt ?? d.ntdt ?? d.nt_dt ?? ''),
            taxablePaisa: p(d.txval),
            igstPaisa: p(d.igst),
            cgstPaisa: p(d.cgst),
            sgstPaisa: p(d.sgst),
            cessPaisa: p(d.cess ?? d.CESS),
            valuePaisa: p(d.val),
          });
        }
      }
    }
    return {
      kind: 'GSTR-2B',
      rows,
      meta: `GSTIN: ${String(root.gstin ?? '—')} · Period: ${String(root.rtnprd ?? '—')}`,
    };
  }

  // GSTR-1 shape (b2b / b2ba / cdnr / cdnra / b2cs)
  if (Array.isArray(root.b2b) || Array.isArray(root.b2ba) || Array.isArray(root.cdnr) || Array.isArray(root.cdnra) || Array.isArray(root.b2cs)) {
    const sumItems = (obj: Record<string, unknown>) => {
      const itms = (obj.itms as Array<Record<string, unknown>> | undefined) ?? [];
      let tx = p(obj.txval);
      let ig = p(obj.iamt);
      let cg = p(obj.camt);
      let sg = p(obj.samt);
      let cs = p(obj.csamt);
      for (const it of itms) {
        const det = (it.itm_det as Record<string, unknown> | undefined) ?? it;
        tx += p(det.txval);
        ig += p(det.iamt);
        cg += p(det.camt);
        sg += p(det.samt);
        cs += p(det.csamt);
      }
      return { tx, ig, cg, sg, cs };
    };

    for (const sec of ['b2b', 'b2ba'] as const) {
      const list = (root[sec] as Array<Record<string, unknown>> | undefined) ?? [];
      for (const sup of list) {
        const invs = (sup.inv as Array<Record<string, unknown>> | undefined) ?? [];
        for (const inv of invs) {
          const { tx, ig, cg, sg, cs } = sumItems(inv);
          rows.push({
            section: sec.toUpperCase(),
            ctin: String(sup.ctin ?? ''),
            name: '',
            docNumber: String(inv.inum ?? ''),
            docDate: String(inv.idt ?? ''),
            taxablePaisa: tx,
            igstPaisa: ig,
            cgstPaisa: cg,
            sgstPaisa: sg,
            cessPaisa: cs,
            valuePaisa: inv.val !== undefined ? p(inv.val) : tx + ig + cg + sg + cs,
          });
        }
      }
    }

    for (const sec of ['cdnr', 'cdnra'] as const) {
      const list = (root[sec] as Array<Record<string, unknown>> | undefined) ?? [];
      for (const sup of list) {
        const nts = (sup.nt as Array<Record<string, unknown>> | undefined) ?? [];
        for (const nt of nts) {
          const { tx, ig, cg, sg, cs } = sumItems(nt);
          rows.push({
            section: `${sec.toUpperCase()} (${String(nt.ntty ?? 'C')})`,
            ctin: String(sup.ctin ?? ''),
            name: '',
            docNumber: String(nt.nt_num ?? nt.ntnum ?? ''),
            docDate: String(nt.nt_dt ?? nt.ntdt ?? ''),
            taxablePaisa: tx,
            igstPaisa: ig,
            cgstPaisa: cg,
            sgstPaisa: sg,
            cessPaisa: cs,
            valuePaisa: nt.val !== undefined ? p(nt.val) : tx + ig + cg + sg + cs,
          });
        }
      }
    }

    for (const item of (root.b2cs as Array<Record<string, unknown>> | undefined) ?? []) {
      const { tx, ig, cg, sg, cs } = sumItems(item);
      rows.push({
        section: 'B2CS',
        ctin: `POS ${String(item.pos ?? '')}`,
        name: `${String(item.sply_ty ?? '')} @ ${String(item.rt ?? '')}%`,
        docNumber: 'Summary',
        docDate: '',
        taxablePaisa: tx,
        igstPaisa: ig,
        cgstPaisa: cg,
        sgstPaisa: sg,
        cessPaisa: cs,
        valuePaisa: tx + ig + cg + sg + cs,
      });
    }

    return {
      kind: 'GSTR-1',
      rows,
      meta: `GSTIN: ${String(root.gstin ?? '—')} · Period: ${String(root.fp ?? '—')}`,
    };
  }

  // Generic GSTR-3B summary fallback
  const supDetails = (root.sup_details as Record<string, Record<string, unknown>> | undefined) ?? {};
  for (const [k, v] of Object.entries(supDetails)) {
    if (v && typeof v === 'object') {
      const tx = p(v.txval);
      const ig = p(v.iamt);
      const cg = p(v.camt);
      const sg = p(v.samt);
      const cs = p(v.csamt);
      rows.push({
        section: '3B',
        ctin: k,
        name: 'Table 3.1 Summary',
        docNumber: k,
        docDate: '',
        taxablePaisa: tx,
        igstPaisa: ig,
        cgstPaisa: cg,
        sgstPaisa: sg,
        cessPaisa: cs,
        valuePaisa: tx + ig + cg + sg + cs,
      });
    }
  }
  return {
    kind: rows.length > 0 ? 'GSTR-3B' : 'JSON',
    rows,
    meta: `GSTIN: ${String(root.gstin ?? '—')} · Period: ${String(root.ret_period ?? root.fp ?? '—')}`,
  };
}

export function JsonViewerClient() {
  const [parsed, setParsed] = useState<{ kind: string; rows: FlatJsonRow[]; meta: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    setError(null);
    try {
      const raw = JSON.parse(await file.text()) as Record<string, unknown>;
      setParsed(flattenGstJson(raw));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid JSON file.');
    }
  };

  const totals = useMemo(() => {
    if (!parsed) return null;
    return parsed.rows.reduce(
      (acc, r) => ({
        tx: acc.tx + r.taxablePaisa,
        ig: acc.ig + r.igstPaisa,
        cg: acc.cg + r.cgstPaisa,
        sg: acc.sg + r.sgstPaisa,
        cs: acc.cs + r.cessPaisa,
        val: acc.val + r.valuePaisa,
      }),
      { tx: 0, ig: 0, cg: 0, sg: 0, cs: 0, val: 0 },
    );
  }, [parsed]);

  const headers = ['Section', 'Counterparty GSTIN', 'Name', 'Doc #', 'Date', 'Taxable ₹', 'IGST ₹', 'CGST ₹', 'SGST ₹', 'Cess ₹', 'Total ₹'];
  const exportRows = () =>
    (parsed?.rows ?? []).map((r) => [
      r.section,
      r.ctin,
      r.name,
      r.docNumber,
      r.docDate,
      (r.taxablePaisa / 100).toFixed(2),
      (r.igstPaisa / 100).toFixed(2),
      (r.cgstPaisa / 100).toFixed(2),
      (r.sgstPaisa / 100).toFixed(2),
      (r.cessPaisa / 100).toFixed(2),
      (r.valuePaisa / 100).toFixed(2),
    ]);

  return (
    <div className="space-y-5">
      <FileDropzone
        accept=".json"
        hint="Drop an official GSTR-1, GSTR-2B, or GSTR-3B portal .json file (max 25 MB)."
        onFile={handleFile}
        onSample={() => {
          setError(null);
          setParsed(flattenGstJson(SAMPLE_GSTR_JSON as unknown as Record<string, unknown>));
        }}
        sampleLabel="Load sample GSTR-1 JSON"
      />

      {error && <div className="rounded-lg border border-vermilion/30 bg-vermilion/5 px-3 py-2 text-xs text-vermilion">{error}</div>}

      {parsed && totals && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rule bg-surface p-4">
            <div className="text-xs">
              <div className="font-semibold text-ink">
                Detected {parsed.kind} · {parsed.rows.length} rows
              </div>
              <div className="font-mono-data text-[11px] text-ink-secondary">{parsed.meta}</div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => exportSafeCsv(`takhti-${parsed.kind.toLowerCase()}.csv`, headers, exportRows())}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-paper px-3 py-1.5 text-xs font-medium hover:border-brass"
              >
                <Download className="h-3.5 w-3.5" /> CSV
              </button>
              <button
                type="button"
                onClick={() => void exportSafeXlsx(`takhti-${parsed.kind.toLowerCase()}.xlsx`, parsed.kind, headers, exportRows())}
                className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-paper hover:opacity-90"
              >
                <Download className="h-3.5 w-3.5" /> XLSX
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-rule bg-surface p-3"><div className="text-[11px] text-ink-secondary">Taxable Sum</div><div className="mt-1 font-mono-data text-sm font-semibold">{formatInr(totals.tx)}</div></div>
            <div className="rounded-xl border border-rule bg-surface p-3"><div className="text-[11px] text-ink-secondary">IGST Sum</div><div className="mt-1 font-mono-data text-sm font-semibold">{formatInr(totals.ig)}</div></div>
            <div className="rounded-xl border border-rule bg-surface p-3"><div className="text-[11px] text-ink-secondary">CGST + SGST Sum</div><div className="mt-1 font-mono-data text-sm font-semibold">{formatInr(totals.cg + totals.sg)}</div></div>
            <div className="rounded-xl border border-rule bg-surface p-3"><div className="text-[11px] text-ink-secondary">Invoice Value Sum</div><div className="mt-1 font-mono-data text-sm font-semibold">{formatInr(totals.val)}</div></div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-rule bg-surface">
            <table className="w-full min-w-[820px] border-collapse text-left text-xs">
              <thead className="border-b border-rule bg-sunk/70 text-[11px] uppercase tracking-wider text-ink-secondary">
                <tr>{headers.map((h) => <th key={h} className="px-3 py-2.5">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-rule/70">
                {parsed.rows.map((r, i) => (
                  <tr key={`${r.section}-${r.docNumber}-${i}`} className="hover:bg-paper/70">
                    <td className="px-3 py-2 font-mono-data">{r.section}</td>
                    <td className="px-3 py-2 font-mono-data">{r.ctin}</td>
                    <td className="px-3 py-2 text-ink-secondary">{r.name || '—'}</td>
                    <td className="px-3 py-2 font-mono-data">{r.docNumber}</td>
                    <td className="px-3 py-2 font-mono-data">{r.docDate || '—'}</td>
                    <td className="px-3 py-2 font-mono-data">{formatInr(r.taxablePaisa)}</td>
                    <td className="px-3 py-2 font-mono-data">{formatInr(r.igstPaisa)}</td>
                    <td className="px-3 py-2 font-mono-data">{formatInr(r.cgstPaisa)}</td>
                    <td className="px-3 py-2 font-mono-data">{formatInr(r.sgstPaisa)}</td>
                    <td className="px-3 py-2 font-mono-data">{formatInr(r.cessPaisa)}</td>
                    <td className="px-3 py-2 font-mono-data font-medium">{formatInr(r.valuePaisa)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {!parsed && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setParsed(flattenGstJson(SAMPLE_GSTR_JSON as unknown as Record<string, unknown>))}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-surface px-3.5 py-2 text-xs text-ink hover:border-brass"
          >
            <Sparkles className="h-3.5 w-3.5 text-brass" /> Inspect sample GSTR-1 JSON
          </button>
        </div>
      )}
    </div>
  );
}
