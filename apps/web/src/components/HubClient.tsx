'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Search, ArrowRight, Lock, CheckCircle2, Clock } from 'lucide-react';
import { CLUSTER_LABELS, TOOLS, type ToolCluster } from '@/lib/tools';

const CLUSTERS: Array<{ key: 'all' | ToolCluster; label: string }> = [
  { key: 'all', label: 'All Tools (12)' },
  { key: 'pre-flight', label: 'Pre-Flight' },
  { key: 'reconcile', label: 'Reconcile & Aging' },
  { key: 'paperwork', label: 'Paperwork' },
];

export function HubClient() {
  const [filter, setFilter] = useState<'all' | ToolCluster>('all');
  const [query, setQuery] = useState('');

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
    <div className="space-y-8">
      <section className="rounded-2xl border border-rule bg-surface p-6 sm:p-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-sunk px-2.5 py-1 text-xs font-medium text-ink-secondary">
              <Lock className="h-3 w-3 text-ok" />
              <span>All 12 Tools Live · 100% Browser-Local</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              Check your GST paperwork locally. Zero uploads.
            </h1>
            <p className="text-sm leading-relaxed text-ink-secondary sm:text-base">
              Deterministic, open-source browser tools for Indian GSTIN validation, Rule 46 sales
              linting, and exact-paisa tax calculations. Drop your files, inspect plain-English
              rule citations, and wipe the slate clean when you close the tab.
            </p>
          </div>

          <div className="flex w-full flex-col gap-2 sm:flex-row lg:w-auto lg:min-w-[340px]">
            <label className="relative flex-1">
              <span className="sr-only">Search tools</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search GSTIN, Rule 46, 2B, HSN..."
                className="w-full rounded-lg border border-rule bg-paper py-2 pl-9 pr-3 text-sm text-ink outline-none transition focus:border-brass focus:bg-surface"
              />
            </label>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {CLUSTERS.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setFilter(c.key)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                filter === c.key
                  ? 'bg-ink text-paper'
                  : 'border border-rule bg-paper text-ink-secondary hover:border-brass hover:text-ink'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </section>

      {grouped.length === 0 ? (
        <div className="rounded-xl border border-dashed border-rule bg-surface p-10 text-center text-sm text-ink-secondary">
          No tools matched &ldquo;{query}&rdquo;.
        </div>
      ) : (
        grouped.map((group) => (
          <section key={group.cluster} className="space-y-3">
            <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-ink-secondary">
                {group.title}
              </h2>
              <p className="text-xs text-ink-muted">{group.subtitle}</p>
            </div>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {group.tools.map((tool) => {
                const isLive = tool.status === 'live';
                const cardClass = `group flex h-full flex-col justify-between rounded-xl border p-4 transition ${
                  isLive
                    ? 'border-rule bg-surface hover:border-brass hover:shadow-sm'
                    : 'border-rule/70 bg-sunk/40 opacity-80'
                }`;

                const body = (
                  <>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-data text-[11px] text-ink-muted">{tool.id}</span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            isLive
                              ? 'bg-ok/10 text-ok'
                              : 'bg-sunk text-ink-secondary'
                          }`}
                        >
                          {isLive ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {isLive ? tool.badge : tool.badge}
                        </span>
                      </div>
                      <h3 className="text-base font-semibold leading-snug text-ink">{tool.name}</h3>
                      <p className="text-xs leading-relaxed text-ink-secondary">
                        {tool.description}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-rule/70 pt-3 text-xs font-medium">
                      {isLive ? (
                        <span className="inline-flex items-center gap-1 text-brass-text group-hover:text-ink">
                          Open tool
                          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                        </span>
                      ) : (
                        <span className="text-ink-muted">Planned in roadmap</span>
                      )}
                      {isLive && <span className="text-[11px] text-ink-muted">Local · Free</span>}
                    </div>
                  </>
                );

                return isLive ? (
                  <Link key={tool.id} href={tool.slug} className={cardClass}>
                    {body}
                  </Link>
                ) : (
                  <div key={tool.id} className={cardClass} aria-disabled="true">
                    {body}
                  </div>
                );
              })}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
