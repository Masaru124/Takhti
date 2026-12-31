'use client';

import { useEffect, useMemo, useState } from 'react';
import { Search, Copy, Check, ExternalLink } from 'lucide-react';
import { FileDropzone } from '@/components/FileDropzone';
import { parseSpreadsheetFile } from '@/lib/spreadsheet';

interface HsnEntry {
  code: string;
  description: string;
  kind: 'HSN' | 'SAC';
}

interface HsnDatasetFile {
  source: string;
  snapshot: string;
  ratesIncluded: boolean;
  count: number;
  items: Array<[string, string, 'H' | 'S']>;
}

const PAGE_SIZE = 200;

export function HsnLookupClient() {
  const [entries, setEntries] = useState<HsnEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [sourceLabel, setSourceLabel] = useState('Loading offline CBIC-derived dataset...');
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'ALL' | 'HSN' | 'SAC'>('ALL');
  const [lenFilter, setLenFilter] = useState<'ALL' | '2' | '4' | '6' | '8'>('ALL');
  const [chapterFilter, setChapterFilter] = useState('');
  const [page, setPage] = useState(0);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/data/hsn-sac.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<HsnDatasetFile>;
      })
      .then((data) => {
        if (!active) return;
        setEntries(
          data.items.map(([code, description, kind]) => ({
            code,
            description,
            kind: kind === 'S' ? 'SAC' : 'HSN',
          })),
        );
        setSourceLabel(`${data.count.toLocaleString('en-IN')} codes · ${data.source} · snapshot ${data.snapshot}`);
      })
      .catch((e: unknown) => {
        if (!active) return;
        setError(e instanceof Error ? `Could not load bundled dataset: ${e.message}` : 'Failed to load dataset.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const chapters = useMemo(() => {
    const set = new Set<string>();
    for (const e of entries) {
      if (e.code.length >= 2) set.add(e.code.slice(0, 2));
    }
    return Array.from(set).sort();
  }, [entries]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((e) => {
      if (kindFilter !== 'ALL' && e.kind !== kindFilter) return false;
      if (lenFilter !== 'ALL' && e.code.length !== Number(lenFilter)) return false;
      if (chapterFilter && !e.code.startsWith(chapterFilter)) return false;
      if (!q) return true;
      return e.code.toLowerCase().includes(q) || e.description.toLowerCase().includes(q);
    });
  }, [entries, query, kindFilter, lenFilter, chapterFilter]);

  useEffect(() => {
    setPage(0);
  }, [query, kindFilter, lenFilter, chapterFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const slice = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const handleImport = async (file: File) => {
    setError(null);
    try {
      const parsed = await parseSpreadsheetFile(file);
      const loaded: HsnEntry[] = [];
      for (const row of parsed.rows.slice(1)) {
        const code = (row[0] ?? '').trim().replace(/\D+/g, '');
        const desc = (row[1] ?? '').trim();
        if (!/^\d{2,8}$/.test(code) || !desc) continue;
        loaded.push({
          code,
          description: desc,
          kind: code.startsWith('99') ? 'SAC' : 'HSN',
        });
      }
      if (loaded.length === 0) {
        setError('Expected column 1 = HSN/SAC digits and column 2 = description.');
        return;
      }
      setEntries(loaded);
      setSourceLabel(`${file.name} (${loaded.length.toLocaleString('en-IN')} codes loaded locally)`);
      setPage(0);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to parse HSN file.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-3 rounded-xl border border-rule bg-surface p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search 22,470 codes by digits (998314, 8471, 4901) or keyword (laptop, plastic, consulting)..."
              className="w-full rounded-lg border border-rule bg-paper py-2 pl-9 pr-3 text-sm outline-none focus:border-brass"
            />
          </label>
          <div className="flex gap-1.5">
            {(['ALL', 'HSN', 'SAC'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setKindFilter(k)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                  kindFilter === k ? 'bg-ink text-paper' : 'border border-rule bg-paper text-ink-secondary'
                }`}
              >
                {k}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-1.5 text-ink-secondary">
            Digits:
            <select
              value={lenFilter}
              onChange={(e) => setLenFilter(e.target.value as 'ALL' | '2' | '4' | '6' | '8')}
              className="rounded border border-rule bg-paper px-2 py-1 font-mono-data text-xs text-ink"
            >
              <option value="ALL">All</option>
              <option value="2">2-digit</option>
              <option value="4">4-digit (B2B ≤ ₹5Cr)</option>
              <option value="6">6-digit (&gt; ₹5Cr)</option>
              <option value="8">8-digit (Export/Import)</option>
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-ink-secondary">
            Chapter:
            <select
              value={chapterFilter}
              onChange={(e) => setChapterFilter(e.target.value)}
              className="rounded border border-rule bg-paper px-2 py-1 font-mono-data text-xs text-ink"
            >
              <option value="">All chapters</option>
              {chapters.map((ch) => (
                <option key={ch} value={ch}>
                  Ch. {ch}
                </option>
              ))}
            </select>
          </label>

          <a
            href="https://cbic-gst.gov.in/gst-goods-services-rates.html"
            target="_blank"
            rel="noopener noreferrer"
            className="ml-auto inline-flex items-center gap-1 font-medium text-info hover:underline"
          >
            Official GST Rate Finder
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
        <span>
          Source: <strong className="text-ink">{sourceLabel}</strong>
        </span>
        <span className="font-mono-data">
          {loading
            ? 'Loading...'
            : `${filtered.length.toLocaleString('en-IN')} match(es) · Page ${page + 1}/${pageCount}`}
        </span>
      </div>

      <div className="overflow-x-auto rounded-xl border border-rule bg-surface">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="border-b border-rule bg-sunk/70 text-[11px] uppercase tracking-wider text-ink-secondary">
            <tr>
              <th className="w-28 px-3 py-2.5">Code</th>
              <th className="w-20 px-3 py-2.5">Type</th>
              <th className="w-16 px-3 py-2.5">Digits</th>
              <th className="px-3 py-2.5">Description</th>
              <th className="w-20 px-3 py-2.5 text-right">Copy</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule/70">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-ink-muted">
                  Loading 22,470 HSN/SAC classification codes locally...
                </td>
              </tr>
            ) : slice.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-ink-muted">
                  No codes matched your filters.
                </td>
              </tr>
            ) : (
              slice.map((item) => (
                <tr key={`${item.kind}-${item.code}`} className="hover:bg-paper/70">
                  <td className="px-3 py-2 font-mono-data font-semibold text-ink">{item.code}</td>
                  <td className="px-3 py-2">
                    <span className="rounded bg-sunk px-1.5 py-0.5 font-mono-data text-[10px]">
                      {item.kind}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-mono-data text-ink-muted">{item.code.length}</td>
                  <td className="px-3 py-2 text-ink-secondary">{item.description}</td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(item.code);
                        setCopiedCode(item.code);
                        setTimeout(() => setCopiedCode(null), 1500);
                      }}
                      className="inline-flex items-center gap-1 rounded border border-rule bg-paper px-2 py-1 text-[11px] hover:border-brass"
                      aria-label={`Copy ${item.code}`}
                    >
                      {copiedCode === item.code ? <Check className="h-3 w-3 text-ok" /> : <Copy className="h-3 w-3" />}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {pageCount > 1 && (
        <div className="flex items-center justify-center gap-2 text-xs">
          <button
            type="button"
            disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="rounded border border-rule bg-surface px-3 py-1 disabled:opacity-40"
          >
            Previous
          </button>
          <span className="font-mono-data text-ink-secondary">
            Page {page + 1} of {pageCount}
          </span>
          <button
            type="button"
            disabled={page >= pageCount - 1}
            onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
            className="rounded border border-rule bg-surface px-3 py-1 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}

      <FileDropzone
        accept=".csv,.xlsx,.xls"
        hint="Optional: override with a newer official CBIC HSN/SAC CSV/XLSX (col 1 = code, col 2 = description)."
        onFile={handleImport}
      />
      {error && (
        <div className="rounded-lg border border-vermilion/30 bg-vermilion/5 px-3 py-2 text-xs text-vermilion">
          {error}
        </div>
      )}
    </div>
  );
}
