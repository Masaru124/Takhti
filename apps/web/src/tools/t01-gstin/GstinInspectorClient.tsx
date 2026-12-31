'use client';

import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ExternalLink,
  Download,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { computeGstinChecksum, inspectGstinBatch } from '@takhti/core';
import { FileDropzone } from '@/components/FileDropzone';
import { exportSafeCsv, exportSafeXlsx, parseSpreadsheetFile } from '@/lib/spreadsheet';

function mk(prefix14: string): string {
  return `${prefix14}${computeGstinChecksum(prefix14)}`;
}

const SAMPLE_GSTINS = [
  '27AAPFU0939F1ZV',
  mk('29AABCB1111B1Z'),
  mk('38AACCC2222C1Z'), // Ladakh
  mk('26AADCD3333D1Z'), // Merged DNH & DD
  mk('25AAECE4444E1Z'), // Discontinued Daman & Diu
  '27AAPFU0939F1ZA', // Bad checksum
  '27AAPFU0939F1ZV', // Duplicate
  '07ABCDE1234F1', // Too short
];

export function GstinInspectorClient() {
  const [text, setText] = useState('');
  const [filter, setFilter] = useState<'all' | 'error' | 'valid' | 'duplicate'>('all');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const rawValues = useMemo(() => {
    return text
      .split(/[\r\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }, [text]);

  const result = useMemo(() => {
    if (rawValues.length === 0) return null;
    return inspectGstinBatch(rawValues);
  }, [rawValues]);

  const filteredRows = useMemo(() => {
    if (!result) return [];
    return result.rows.filter((r) => {
      const hasErr = r.findings.some((f) => f.severity === 'error');
      if (filter === 'error') return hasErr;
      if (filter === 'valid') return !hasErr;
      if (filter === 'duplicate') return r.isDuplicate;
      return true;
    });
  }, [result, filter]);

  const handleFile = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const parsed = await parseSpreadsheetFile(file);
      const flat: string[] = [];
      for (const row of parsed.rows) {
        const hit = row.find((c) => /^[0-9]{2}[A-Za-z0-9]{10,13}$/.test(c.replace(/\s+/g, '')));
        if (hit) flat.push(hit.trim());
        else if (row[0] && row[0].trim() && !/gstin/i.test(row[0])) flat.push(row[0].trim());
      }
      if (flat.length === 0) {
        setError('Could not find any GSTIN-like values in the first worksheet.');
      } else {
        setText(flat.join('\n'));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to parse file.');
    } finally {
      setBusy(false);
    }
  };

  const exportRows = () =>
    (result?.rows ?? []).map((r) => {
      const hasErr = r.findings.some((f) => f.severity === 'error');
      return [
        r.rowIndex + 1,
        r.normalized,
        hasErr ? 'Invalid' : 'Valid Format & Checksum',
        r.stateCode ?? '',
        r.stateName ?? '',
        r.pan ?? '',
        r.entityTypeLabel ?? '',
        r.expectedChecksum ?? '',
        r.isDuplicate ? 'Yes' : 'No',
        r.findings.map((f) => `[${f.ruleId}] ${f.message}`).join(' | '),
      ];
    });

  const exportHeaders = [
    'Row',
    'GSTIN',
    'Offline Status',
    'State Code',
    'State Name',
    'PAN',
    'Entity Type',
    'Expected Checksum',
    'Duplicate',
    'Findings',
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-2 rounded-xl border border-rule bg-surface p-4">
          <div className="flex items-center justify-between">
            <label htmlFor="gstin-input" className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
              Paste GSTINs (newline, comma, or semicolon separated)
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setText(SAMPLE_GSTINS.join('\n'));
                }}
                className="inline-flex items-center gap-1 rounded border border-rule bg-paper px-2 py-1 text-[11px] font-medium text-ink hover:border-brass"
              >
                <Sparkles className="h-3 w-3 text-brass" />
                Load sample
              </button>
              {text && (
                <button
                  type="button"
                  onClick={() => setText('')}
                  className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] text-ink-secondary hover:bg-sunk hover:text-vermilion"
                >
                  <Trash2 className="h-3 w-3" />
                  Clear
                </button>
              )}
            </div>
          </div>
          <textarea
            id="gstin-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={8}
            placeholder={'27AAPFU0939F1ZV\n29BBBBB1111B1Z...'}
            className="w-full rounded-lg border border-rule bg-paper p-3 font-mono-data text-xs leading-relaxed text-ink outline-none focus:border-brass"
          />
        </div>

        <div className="flex flex-col justify-between gap-3">
          <FileDropzone
            accept=".csv,.xlsx,.xls,.txt"
            hint="Accepts .csv, .xlsx, .xls, or .txt (max 25 MB, 100k rows). Automatically detects GSTIN columns."
            busy={busy}
            onFile={handleFile}
            onSample={() => {
              setError(null);
              setText(SAMPLE_GSTINS.join('\n'));
            }}
          />
          {error && (
            <div className="rounded-lg border border-vermilion/30 bg-vermilion/5 px-3 py-2 text-xs text-vermilion">
              {error}
            </div>
          )}
        </div>
      </div>

      {result && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-rule bg-surface p-3.5">
              <div className="text-[11px] text-ink-secondary">Total Inspected</div>
              <div className="mt-1 font-mono-data text-xl font-semibold">{result.summary.total}</div>
            </div>
            <div className="rounded-xl border border-rule bg-surface p-3.5">
              <div className="text-[11px] text-ok">Valid Structure &amp; Checksum</div>
              <div className="mt-1 font-mono-data text-xl font-semibold text-ok">
                {result.summary.valid}
              </div>
            </div>
            <div className="rounded-xl border border-rule bg-surface p-3.5">
              <div className="text-[11px] text-vermilion">Errors</div>
              <div className="mt-1 font-mono-data text-xl font-semibold text-vermilion">
                {result.summary.invalid}
              </div>
            </div>
            <div className="rounded-xl border border-rule bg-surface p-3.5">
              <div className="text-[11px] text-warn">Duplicate Entries</div>
              <div className="mt-1 font-mono-data text-xl font-semibold text-warn">
                {result.summary.duplicates}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', `All (${result.summary.total})`],
                  ['error', `Errors (${result.summary.invalid})`],
                  ['valid', `Valid (${result.summary.valid})`],
                  ['duplicate', `Duplicates (${result.summary.duplicates})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    filter === key
                      ? 'bg-ink text-paper'
                      : 'border border-rule bg-surface text-ink-secondary hover:border-brass'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => exportSafeCsv('takhti-gstin-check.csv', exportHeaders, exportRows())}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rule bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-brass"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  void exportSafeXlsx('takhti-gstin-check.xlsx', 'GSTIN Check', exportHeaders, exportRows())
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-xs font-medium text-paper hover:opacity-90"
              >
                <Download className="h-3.5 w-3.5" />
                Export XLSX
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-rule bg-surface">
            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead className="border-b border-rule bg-sunk/70 text-[11px] uppercase tracking-wider text-ink-secondary">
                <tr>
                  <th className="px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">GSTIN</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">State</th>
                  <th className="px-3 py-2.5">PAN / Entity</th>
                  <th className="px-3 py-2.5">Notes &amp; Rule IDs</th>
                  <th className="px-3 py-2.5 text-right">Portal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule/70">
                {filteredRows.map((row) => {
                  const hasErr = row.findings.some((f) => f.severity === 'error');
                  const hasWarn = row.findings.some((f) => f.severity === 'warning');
                  return (
                    <tr key={`${row.rowIndex}-${row.normalized}`} className="align-top hover:bg-paper/70">
                      <td className="px-3 py-2.5 font-mono-data text-ink-muted">{row.rowIndex + 1}</td>
                      <td className="px-3 py-2.5 font-mono-data font-medium text-ink">
                        {row.normalized}
                      </td>
                      <td className="px-3 py-2.5">
                        {hasErr ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-vermilion/10 px-2 py-0.5 text-[11px] font-medium text-vermilion">
                            <XCircle className="h-3 w-3" /> Error
                          </span>
                        ) : hasWarn ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-warn/10 px-2 py-0.5 text-[11px] font-medium text-warn">
                            <AlertTriangle className="h-3 w-3" /> Check
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-ok/10 px-2 py-0.5 text-[11px] font-medium text-ok">
                            <CheckCircle2 className="h-3 w-3" /> Valid
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-ink-secondary">
                        {row.stateCode ? (
                          <>
                            <span className="font-mono-data font-medium text-ink">{row.stateCode}</span>{' '}
                            {row.stateName ?? 'Unknown'}
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-ink-secondary">
                        {row.pan ? (
                          <div>
                            <div className="font-mono-data text-ink">{row.pan}</div>
                            <div className="text-[11px] text-ink-muted">{row.entityTypeLabel ?? 'Other'}</div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="max-w-xs px-3 py-2.5">
                        {row.findings.length === 0 ? (
                          <span className="text-ink-muted">Mod-36 checksum &amp; structure OK.</span>
                        ) : (
                          <ul className="space-y-1">
                            {row.findings.map((f, i) => (
                              <li key={`${f.ruleId}-${i}`} className="text-[11px] leading-snug">
                                <span className="mr-1 rounded bg-sunk px-1 py-0.5 font-mono-data text-[10px] text-ink-secondary">
                                  {f.ruleId}
                                </span>
                                <span className="text-ink-secondary">{f.message}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <a
                          href="https://services.gst.gov.in/services/searchtp"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-info hover:underline"
                          title="Verify active/cancelled status on the official GST portal"
                        >
                          Live
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
