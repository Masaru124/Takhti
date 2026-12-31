'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import {
  Banknote,
  Braces,
  Calculator,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  FileArchive,
  FileCheck2,
  FileLock2,
  GitCompareArrows,
  Percent,
  Search,
  ShieldCheck,
  Table2,
  XCircle,
} from 'lucide-react';
import { inspectGstin } from '@takhti/core';
import { CLUSTER_LABELS, TOOLS, type ToolCluster, type ToolIconKey } from '@/lib/tools';

const SAMPLE_GSTIN = '27AAPFU0939F1ZV';

const CLUSTERS: Array<{ key: 'all' | ToolCluster; label: string }> = [
  { key: 'all', label: 'All tools' },
  { key: 'pre-flight', label: 'Pre-flight' },
  { key: 'reconcile', label: 'Reconcile' },
  { key: 'paperwork', label: 'Paperwork' },
];

function ToolIcon({ name }: { name: ToolIconKey }) {
  const cls = 'h-4 w-4 shrink-0 text-ink-secondary transition-colors group-hover:text-ink';
  switch (name) {
    case 'shield-check':
      return <ShieldCheck className={cls} aria-hidden="true" />;
    case 'file-check':
      return <FileCheck2 className={cls} aria-hidden="true" />;
    case 'calculator':
      return <Calculator className={cls} aria-hidden="true" />;
    case 'search':
      return <Search className={cls} aria-hidden="true" />;
    case 'git-compare':
      return <GitCompareArrows className={cls} aria-hidden="true" />;
    case 'calendar-clock':
      return <CalendarClock className={cls} aria-hidden="true" />;
    case 'braces':
      return <Braces className={cls} aria-hidden="true" />;
    case 'banknote':
      return <Banknote className={cls} aria-hidden="true" />;
    case 'file-archive':
      return <FileArchive className={cls} aria-hidden="true" />;
    case 'file-lock':
      return <FileLock2 className={cls} aria-hidden="true" />;
    case 'table':
      return <Table2 className={cls} aria-hidden="true" />;
    case 'percent':
      return <Percent className={cls} aria-hidden="true" />;
  }
}

export function HubClient() {
  const [filter, setFilter] = useState<'all' | ToolCluster>('all');
  const [query, setQuery] = useState('');
  const [quickGstin, setQuickGstin] = useState(SAMPLE_GSTIN);

  const assay = useMemo(() => {
    const cleaned = quickGstin.trim().toUpperCase();
    if (!cleaned) return null;
    return inspectGstin(cleaned, 1);
  }, [quickGstin]);

  const isValidGstin = Boolean(assay && assay.isValidFormat && assay.isValidChecksum);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOOLS.filter((tool) => {
      if (filter !== 'all' && tool.cluster !== filter) return false;
      if (!q) return true;
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q) ||
        tool.keywords.some((k) => k.includes(q))
      );
    });
  }, [filter, query]);

  const grouped = useMemo(() => {
    const order: ToolCluster[] = ['pre-flight', 'reconcile', 'paperwork'];
    return order
      .map((cluster) => ({
        cluster,
        ...CLUSTER_LABELS[cluster],
        tools: filtered.filter((t) => t.cluster === cluster),
      }))
      .filter((g) => g.tools.length > 0);
  }, [filtered]);

  return (
    <div className="space-y-14">
      {/* Bold Takhti Writing Slate Hero backed by real studio photography */}
      <section className="takhti-slate relative overflow-hidden rounded-2xl border border-brass/35 px-6 py-9 shadow-xl sm:px-10 sm:py-12">
        <img
          src="/images/og-takhti.jpg"
          alt=""
          width={1344}
          height={756}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-right opacity-75"
          aria-hidden="true"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#131a22] via-[#131a22]/88 to-[#131a22]/35"
        />

        <div className="relative grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center lg:gap-10 sm:pl-4">
          <div className="space-y-5 lg:col-span-7">
            <div className="flex items-center gap-3">
              <span className="text-lg font-medium text-brass" lang="hi">
                तख़्ती
              </span>
              <span className="h-px w-8 bg-brass/50" aria-hidden="true" />
              <span className="text-xs text-slate-muted">Offline GST and MSME slate</span>
            </div>

            <h1 className="font-display max-w-xl text-4xl font-semibold leading-[1.04] tracking-[-0.025em] text-slate-ink sm:text-[52px]">
              Check your GST slate. Wipe it clean.
            </h1>

            <p className="max-w-lg text-[15px] leading-relaxed text-slate-muted sm:text-base">
              Twelve deterministic browser tools for Indian tax registers, GSTR-2B matching, bank
              audits, and invoice PDFs. Nothing uploads to a server.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                href="/tools/sales-linter/"
                className="inline-flex items-center rounded-md bg-brass px-5 py-2.5 text-sm font-semibold text-slate-deep transition-opacity hover:opacity-90"
              >
                Open Sales Linter
              </Link>
              <a
                href="#tool-index"
                className="text-sm font-medium text-slate-ink underline decoration-brass/60 underline-offset-4 transition-colors hover:text-brass"
              >
                Browse all 12 tools
              </a>
            </div>
          </div>

          {/* Signature: ivory cotton-paper Assay Slip pinned onto the dark slate */}
          <div className="rounded-xl border border-rule-strong bg-surface p-5 text-ink shadow-2xl lg:col-span-5">
            <div className="flex items-center justify-between gap-2 border-b-2 border-vermilion/80 pb-2.5">
              <label htmlFor="hero-gstin" className="font-display text-base font-semibold text-ink">
                Quick GSTIN assay
              </label>
              <span className="text-xs text-ink-muted">Sample input</span>
            </div>

            <div className="mt-3">
              <input
                id="hero-gstin"
                type="text"
                value={quickGstin}
                maxLength={15}
                spellCheck={false}
                autoComplete="off"
                onChange={(e) => setQuickGstin(e.target.value.toUpperCase())}
                placeholder="27AAPFU0939F1ZV"
                className="w-full rounded-md border border-rule-strong bg-paper px-3 py-2.5 font-mono-data text-sm font-medium text-ink transition-colors focus:border-brass focus:bg-surface"
              />
            </div>

            <div className="mt-4 min-h-[118px] border-t border-rule pt-3.5 text-xs">
              {!assay ? (
                <p className="text-ink-muted">
                  Type or paste a 15-character GSTIN to inspect structure and Mod-36 checksum.
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5 font-medium">
                      {isValidGstin ? (
                        <>
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-ok" aria-hidden="true" />
                          <span className="text-ok">Valid format and checksum</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="h-4 w-4 shrink-0 text-vermilion" aria-hidden="true" />
                          <span className="truncate text-vermilion">
                            {assay.findings[0]?.message ?? 'Invalid GSTIN'}
                          </span>
                        </>
                      )}
                    </div>
                    <span
                      className={`assay-stamp shrink-0 rounded px-1.5 py-0.5 font-mono-data text-[10px] font-semibold ${isValidGstin ? 'text-ok' : 'text-vermilion'
                        }`}
                    >
                      {isValidGstin ? 'PASS' : 'FAIL'}
                    </span>
                  </div>

                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    <div>
                      <dt className="text-ink-muted">State</dt>
                      <dd className="mt-0.5 font-medium text-ink">
                        {assay.stateName
                          ? `${assay.stateCode} ${assay.stateName}`
                          : assay.stateCode || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Entity type</dt>
                      <dd className="mt-0.5 font-medium text-ink">{assay.entityTypeLabel ?? '—'}</dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Expected check</dt>
                      <dd className="mt-0.5 font-mono-data font-semibold text-ink">
                        {assay.expectedChecksum ?? '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-ink-muted">Verification</dt>
                      <dd className="mt-0.5 text-ink-secondary">Offline only</dd>
                    </div>
                  </dl>
                </div>
              )}
            </div>

            <div className="mt-3 flex items-center justify-between border-t border-rule pt-3 text-xs">
              <span className="text-ink-muted">Checking a whole spreadsheet?</span>
              <Link
                href="/tools/gstin-inspector/"
                className="font-semibold text-brass-text underline decoration-brass underline-offset-2 transition-colors hover:text-ink"
              >
                Batch check
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Three-Beat Takhti Flow Graphic Strip */}
      <section aria-label="How Takhti works" className="grid grid-cols-1 gap-6 border-y border-rule py-7 sm:grid-cols-3 sm:gap-8">
        <div className="flex items-start gap-3.5">
          <svg viewBox="0 0 36 36" fill="none" className="h-9 w-9 shrink-0" aria-hidden="true">
            <rect x="2" y="2" width="32" height="32" rx="6" fill="#EBE3D1" stroke="#B6A98E" />
            <path d="M18 10V22M18 22L13 17M18 22L23 17" stroke="#131A22" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            <line x1="11" y1="26" x2="25" y2="26" stroke="#B03122" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <div>
            <h2 className="font-display text-base font-semibold text-ink">Drop your register</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
              Open Tally, Zoho, Excel, bank CSV, or GST JSON directly in browser memory.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3.5">
          <svg viewBox="0 0 36 36" fill="none" className="h-9 w-9 shrink-0" aria-hidden="true">
            <rect x="2" y="2" width="32" height="32" rx="6" fill="#EBE3D1" stroke="#B6A98E" />
            <circle cx="16.5" cy="16.5" r="6" stroke="#131A22" strokeWidth="1.8" />
            <line x1="21" y1="21" x2="26" y2="26" stroke="#745209" strokeWidth="2" strokeLinecap="round" />
            <line x1="14" y1="16.5" x2="19" y2="16.5" stroke="#B03122" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <div>
            <h2 className="font-display text-base font-semibold text-ink">Inspect exact rules</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
              Deterministic integer-paisa checks with plain citations, never AI tax guesses.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-3.5">
          <svg viewBox="0 0 36 36" fill="none" className="h-9 w-9 shrink-0" aria-hidden="true">
            <rect x="2" y="2" width="32" height="32" rx="6" fill="#EBE3D1" stroke="#B6A98E" />
            <path d="M10 24L24 10L27 13L13 27H10V24Z" stroke="#131A22" strokeWidth="1.7" strokeLinejoin="round" />
            <line x1="10" y1="27" x2="26" y2="27" stroke="#1B6543" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <div>
            <h2 className="font-display text-base font-semibold text-ink">Export and wipe clean</h2>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
              Download formula-safe CSV, XLSX, or redacted PDFs, then close the tab.
            </p>
          </div>
        </div>
      </section>

      {/* Featured Flagship Workbench (real sample output previews) */}
      <section aria-label="Core workflows" className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">
            Start with the three heavy jobs
          </h2>
          <span className="text-xs text-ink-muted">Sample previews from built-in test datasets</span>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Link
            href="/tools/sales-linter/"
            className="group flex flex-col justify-between rounded-xl border border-rule bg-surface p-5 transition-colors hover:border-slate-deep"
          >
            <div>
              <h3 className="font-display text-lg font-semibold text-ink">Sales Register Linter</h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                Spot inter-state tax-head swaps, serial gaps, short HSN codes, and RCM traps before
                filing GSTR-1.
              </p>
            </div>
            <div className="mt-4 rounded-lg border border-rule bg-paper p-3 font-mono-data text-[11px] leading-relaxed">
              <div className="flex justify-between text-vermilion">
                <span>TKT-POS-001</span>
                <span>INV/26-27/102</span>
              </div>
              <div className="mt-1 flex justify-between text-warn">
                <span>TKT-INV-004</span>
                <span>Gap before 104</span>
              </div>
            </div>
          </Link>

          <Link
            href="/tools/gstr2b-ims-diff/"
            className="group flex flex-col justify-between rounded-xl border border-rule bg-slate-deep p-5 text-slate-ink transition-opacity hover:opacity-95"
          >
            <div>
              <h3 className="font-display text-lg font-semibold text-slate-ink">
                GSTR-2B and IMS Diff
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-slate-muted">
                Reconcile books against portal JSON, roll over pending snapshots, and flag deemed
                acceptance risk.
              </p>
            </div>
            <div className="mt-4 rounded-lg border border-slate-line bg-slate-mid p-3 font-mono-data text-[11px] leading-relaxed">
              <div className="flex justify-between text-slate-ink">
                <span>Matched invoices</span>
                <span className="text-brass">2</span>
              </div>
              <div className="mt-1 flex justify-between text-slate-muted">
                <span>Tax-head / value diff</span>
                <span className="text-slate-ink">₹1,080.00</span>
              </div>
            </div>
          </Link>

          <Link
            href="/tools/payment-audit/"
            className="group flex flex-col justify-between rounded-xl border border-rule bg-surface p-5 transition-colors hover:border-slate-deep"
          >
            <div>
              <h3 className="font-display text-lg font-semibold text-ink">
                Bank Statement Payment Audit
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                Match paid invoices against HDFC, ICICI, SBI, or Axis exports to catch missing
                credits and bounces.
              </p>
            </div>
            <div className="mt-4 rounded-lg border border-rule bg-paper p-3 font-mono-data text-[11px] leading-relaxed">
              <div className="flex justify-between text-vermilion">
                <span>No bank credit</span>
                <span>₹1,18,000.00</span>
              </div>
              <div className="mt-1 flex justify-between text-warn">
                <span>TDS 194J adjusted</span>
                <span>₹4,000.00</span>
              </div>
            </div>
          </Link>
        </div>
      </section>

      {/* Editorial Takhti Story Band */}
      <section aria-label="Why it is called Takhti" className="grid grid-cols-1 gap-6 overflow-hidden rounded-2xl border border-rule-strong bg-surface lg:grid-cols-12 lg:items-center lg:gap-0">
        <div className="lg:col-span-6">
          <img
            src="/images/takhti-desk.jpg"
            alt="Traditional Indian wooden takhti writing slate, hand-cut bamboo kalam reed pen, brass dawaat inkwell, and stitched red bahi-khata ledger on cream cotton paper"
            width={1344}
            height={756}
            className="h-full w-full object-cover"
          />
        </div>
        <div className="space-y-3 p-6 sm:p-8 lg:col-span-6 lg:p-10">
          <div className="flex items-center gap-3">
            <span className="font-display text-xl font-semibold text-vermilion" lang="hi">
              तख़्ती
            </span>
            <span className="h-px w-8 bg-rule-strong" aria-hidden="true" />
            <span className="text-xs text-ink-muted">Slate, kalam, and red-cloth ledger</span>
          </div>
          <h2 className="font-display text-2xl font-semibold leading-tight tracking-tight text-ink sm:text-[28px]">
            Built around a slate you wash clean every evening.
          </h2>
          <p className="text-sm leading-relaxed text-ink-secondary">
            A wooden takhti was coated with multani mitti clay, used for sums, and washed blank at
            dusk. That is how Takhti handles your GST registers: everything runs inside browser
            memory and vanishes when you close the tab.
          </p>
        </div>
      </section>

      {/* Complete Bahi-Khata Ruled Tool Index */}
      <section id="tool-index" className="scroll-mt-20 space-y-8">
        <div className="flex flex-col gap-4 border-b border-rule sm:flex-row sm:items-end sm:justify-between">
          <div
            className="flex flex-wrap items-center gap-6"
            role="tablist"
            aria-label="Filter tools by category"
          >
            {CLUSTERS.map((c) => {
              const active = filter === c.key;
              return (
                <button
                  key={c.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(c.key)}
                  className={`border-b-2 pb-2.5 text-sm font-medium transition-colors ${active
                    ? 'border-vermilion text-ink'
                    : 'border-transparent text-ink-secondary hover:text-ink'
                    }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>

          <label className="relative mb-2 w-full sm:w-64">
            <span className="sr-only">Search tools</span>
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search GSTIN, 2B, HSN..."
              className="w-full rounded-md border border-rule-strong bg-surface py-1.5 pl-8 pr-3 text-xs text-ink transition-colors placeholder:text-ink-muted focus:border-brass"
            />
          </label>
        </div>

        {grouped.length === 0 ? (
          <div className="rounded-xl border border-dashed border-rule-strong bg-surface p-10 text-center text-sm text-ink-secondary">
            No tools matched &ldquo;{query}&rdquo;. Clear the search box to view all 12 tools.
          </div>
        ) : (
          <div className="space-y-10">
            {grouped.map((group) => (
              <div key={group.cluster} className="space-y-3">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                  <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">
                    {group.title}
                  </h2>
                  <p className="text-xs text-ink-secondary">{group.subtitle}</p>
                </div>

                {/* Single bordered cotton-paper ledger sheet with internal hairlines */}
                <ul className="grid grid-cols-1 divide-y divide-rule overflow-hidden rounded-xl border border-rule bg-surface md:grid-cols-2 md:divide-y-0">
                  {group.tools.map((tool, idx) => (
                    <li
                      key={tool.id}
                      className={`group relative transition-colors hover:bg-paper-deep/65 ${idx % 2 === 1 ? 'md:border-l md:border-rule' : ''
                        } ${idx >= 2 ? 'md:border-t md:border-rule' : ''}`}
                    >
                      <Link
                        href={tool.slug}
                        className="flex h-full items-start justify-between gap-4 px-5 py-4 focus-visible:outline-offset-[-2px]"
                      >
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="mt-1">
                            <ToolIcon name={tool.icon} />
                          </span>
                          <div className="min-w-0">
                            <h3 className="text-[15px] font-semibold leading-snug text-ink">
                              {tool.name}
                            </h3>
                            <p className="mt-1 text-[13px] leading-relaxed text-ink-secondary">
                              {tool.description}
                            </p>
                          </div>
                        </div>
                        <ChevronRight
                          className="mt-1 h-4 w-4 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5 group-hover:text-ink"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
