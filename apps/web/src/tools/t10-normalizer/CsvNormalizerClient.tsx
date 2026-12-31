'use client';

import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { detectHeaderRow, parseIndianDate, parseRupeesToPaisa } from '@takhti/core';
import { FileDropzone } from '@/components/FileDropzone';
import { exportSafeCsv, exportSafeXlsx, parseSpreadsheetFile } from '@/lib/spreadsheet';

const SAMPLE_MESSY: string[][] = [
  ['Exported from Tally Prime 4.1'],
  ['Period: 01.04.26 to 30.06.26'],
  [],
  ['  Date  ', ' Party Name ', ' Amount (₹) '],
  ['05.04.2026', '  Kaveri Plastics  ', '1,25,000.50'],
  ['12/04/26', 'Deccan Systems', '₹ 40,000'],
  ['05.04.2026', '  Kaveri Plastics  ', '1,25,000.50'],
];

export function CsvNormalizerClient() {
  const [rawRows, setRawRows] = useState<string[][] | null>(null);
  const [fileName, setFileName] = useState('');
  const [dedupe, setDedupe] = useState(true);
  const [normalizeDates, setNormalizeDates] = useState(true);
  const [normalizeMoney, setNormalizeMoney] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    setError(null);
    try {
      const parsed = await parseSpreadsheetFile(file);
      setRawRows(parsed.rows);
      setFileName(file.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to parse file.');
    }
  };

  const cleaned = useMemo(() => {
    if (!rawRows) return null;
    const detected = detectHeaderRow(rawRows);
    const seen = new Set<string>();
    let duplicatesRemoved = 0;

    const cleanRows: string[][] = [];
    for (const row of detected.dataRows) {
      const out = detected.headers.map((h, idx) => {
        const cell = (row[idx] ?? '').trim().replace(/\s+/g, ' ');
        if (!cell) return '';
        if (normalizeDates && /date/i.test(h)) {
          const iso = parseIndianDate(cell);
          if (iso) return iso;
        }
        if (normalizeMoney && /(amount|value|tax|igst|cgst|sgst|cess|total|rate)/i.test(h)) {
          const pm = parseRupeesToPaisa(cell);
          if (pm.paisa !== null) return (pm.paisa / 100).toFixed(2);
        }
        return cell;
      });
      const sig = out.join('||').toLowerCase();
      if (dedupe && seen.has(sig)) {
        duplicatesRemoved++;
        continue;
      }
      seen.add(sig);
      cleanRows.push(out);
    }

    return {
      headerRow: detected.headerRowIndex + 1,
      headers: detected.headers,
      rows: cleanRows,
      duplicatesRemoved,
    };
  }, [rawRows, dedupe, normalizeDates, normalizeMoney]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-4 rounded-xl border border-rule bg-surface p-4 text-xs">
        <label className="flex items-center gap-2"><input type="checkbox" checked={normalizeDates} onChange={(e) => setNormalizeDates(e.target.checked)} className="h-4 w-4 accent-ink" /> Normalize date columns → ISO YYYY-MM-DD</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={normalizeMoney} onChange={(e) => setNormalizeMoney(e.target.checked)} className="h-4 w-4 accent-ink" /> Clean Indian comma numbers &amp; ₹ symbols</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={dedupe} onChange={(e) => setDedupe(e.target.checked)} className="h-4 w-4 accent-ink" /> Remove exact duplicate rows</label>
      </div>

      <FileDropzone
        accept=".csv,.xlsx,.xls"
        hint="Drop a messy Tally, Zoho, or Excel export (.xlsx, .xls, .csv)."
        onFile={handleFile}
        onSample={() => { setRawRows(SAMPLE_MESSY); setFileName('sample-messy-tally.xlsx'); setError(null); }}
        sampleLabel="Load messy sample export"
      />

      {error && <div className="rounded-lg border border-vermilion/30 bg-vermilion/5 px-3 py-2 text-xs text-vermilion">{error}</div>}

      {cleaned && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rule bg-surface p-3.5 text-xs">
            <span>
              <strong>{fileName}</strong> · Header detected on row <span className="font-mono-data">{cleaned.headerRow}</span> ·{' '}
              <span className="font-mono-data">{cleaned.rows.length}</span> clean rows ·{' '}
              <span className="font-mono-data text-warn">{cleaned.duplicatesRemoved}</span> duplicate(s) removed
            </span>
            <div className="flex gap-2">
              <button type="button" onClick={() => exportSafeCsv('takhti-cleaned.csv', cleaned.headers, cleaned.rows)} className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-paper px-3 py-1.5 font-medium hover:border-brass"><Download className="h-3.5 w-3.5" /> Clean CSV</button>
              <button type="button" onClick={() => void exportSafeXlsx('takhti-cleaned.xlsx', 'Cleaned', cleaned.headers, cleaned.rows)} className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 font-medium text-paper hover:opacity-90"><Download className="h-3.5 w-3.5" /> Clean XLSX</button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-rule bg-surface">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-rule bg-sunk/70 text-[11px] uppercase text-ink-secondary">
                <tr>{cleaned.headers.map((h) => <th key={h} className="px-3 py-2.5">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-rule/70">
                {cleaned.rows.slice(0, 100).map((r, i) => (
                  <tr key={i}>{r.map((c, j) => <td key={j} className="px-3 py-2 font-mono-data">{c}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
