'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Search, ShieldCheck, Command, X } from 'lucide-react';
import { RULE_SNAPSHOT_DATE, RULE_SNAPSHOT_LABEL } from '@takhti/core';
import { useRouter } from 'next/navigation';
import { TOOLS } from '@/lib/tools';

export function SiteHeader() {
  const router = useRouter();
  const [swReady, setSwReady] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => {
          if (reg.active || navigator.serviceWorker.controller) {
            setSwReady(true);
          } else {
            reg.addEventListener('updatefound', () => {
              const installing = reg.installing;
              if (!installing) return;
              installing.addEventListener('statechange', () => {
                if (installing.state === 'activated') setSwReady(true);
              });
            });
          }
        })
        .catch(() => {
          // Dev mode has no generated sw.js — safe to ignore
        });
    }
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowPalette((prev) => !prev);
      } else if (e.key === 'Escape') {
        setShowPalette(false);
        setShowPrivacy(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const filteredTools = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return TOOLS;
    return TOOLS.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q) ||
        t.keywords.some((k) => k.includes(q)),
    );
  }, [query]);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-line bg-slate-deep/95 text-slate-ink backdrop-blur">
        <div className="mx-auto flex h-15 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3.5">
            <Link href="/" className="flex shrink-0 items-center gap-2.5 text-slate-ink transition-opacity hover:opacity-85">
              <img src="/icon.svg" alt="" width={28} height={28} className="rounded-[6px] ring-1 ring-brass/35" />
              <span className="font-display text-lg font-semibold tracking-tight">Takhti</span>
              <span className="hidden text-xs text-brass/90 sm:inline" lang="hi">
                तख़्ती
              </span>
            </Link>
            <span className="hidden h-4 w-px bg-slate-line md:inline-block" aria-hidden="true" />
            <span className="hidden text-xs text-slate-muted md:inline">
              Local slate for Indian GST and MSME files
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPalette(true)}
              className="hidden items-center gap-2 rounded-md border border-slate-line bg-slate-mid px-2.5 py-1.5 text-xs text-slate-muted transition-colors hover:border-brass/70 hover:text-slate-ink sm:inline-flex"
              aria-label="Open command palette"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Find tool</span>
              <kbd className="inline-flex items-center gap-0.5 rounded bg-slate-deep px-1 py-0.5 font-mono-data text-[10px] text-slate-muted">
                <Command className="h-2.5 w-2.5" />K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setShowPrivacy(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-line bg-slate-mid px-2.5 py-1.5 text-xs font-medium text-slate-ink transition-colors hover:border-brass/70"
            >
              <ShieldCheck
                className={`h-3.5 w-3.5 ${swReady ? 'text-brass' : 'text-slate-muted'}`}
                aria-hidden="true"
              />
              <span>{swReady ? 'Offline ready' : 'Local only'}</span>
            </button>
          </div>
        </div>
      </header>

      {showPrivacy && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="privacy-title"
          onClick={() => setShowPrivacy(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-rule bg-surface p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-ok" />
                <h2 id="privacy-title" className="font-display text-lg font-semibold text-ink">
                  Verify zero-upload privacy
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowPrivacy(false)}
                className="rounded p-1 text-ink-secondary transition-colors hover:bg-sunk hover:text-ink"
                aria-label="Close privacy dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
              Takhti has no backend server, no database, and no analytics. Uploaded files stay in
              this tab&apos;s memory and clear when you close it.
            </p>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-xs leading-relaxed text-ink-secondary">
              <li>Switch off Wi-Fi or set DevTools Network to Offline, then run any tool.</li>
              <li>
                Static Cloudflare Pages output includes per-route SHA-256 CSP headers with{' '}
                <code className="font-mono-data">connect-src &apos;self&apos;</code>.
              </li>
              <li>
                Rule snapshot: <span className="font-mono-data">{RULE_SNAPSHOT_DATE}</span> (
                {RULE_SNAPSHOT_LABEL}).
              </li>
            </ol>
            <div className="mt-5 flex items-center justify-between border-t border-rule pt-3.5">
              <button
                type="button"
                onClick={() => {
                  localStorage.clear();
                  setShowPrivacy(false);
                }}
                className="text-xs font-medium text-vermilion hover:underline"
              >
                Clear saved settings
              </button>
              <button
                type="button"
                onClick={() => setShowPrivacy(false)}
                className="rounded-md bg-ink px-3.5 py-1.5 text-xs font-medium text-paper transition-opacity hover:opacity-90"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {showPalette && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-ink/55 px-4 pt-20 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
          onClick={() => setShowPalette(false)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-xl border border-rule bg-surface shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-rule px-3.5 py-3">
              <Search className="h-4 w-4 text-ink-secondary" />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tools (GSTIN, Rule 46, 2B, HSN, bank...)"
                className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted"
              />
              <button
                type="button"
                onClick={() => setShowPalette(false)}
                className="rounded px-1.5 py-0.5 text-[11px] text-ink-secondary transition-colors hover:bg-sunk"
              >
                Esc
              </button>
            </div>
            <ul className="max-h-72 overflow-y-auto p-1.5">
              {filteredTools.length === 0 ? (
                <li className="px-3 py-6 text-center text-xs text-ink-secondary">
                  No matching tools.
                </li>
              ) : (
                filteredTools.map((tool) => (
                  <li key={tool.id}>
                    <button
                      type="button"
                      disabled={tool.status !== 'live'}
                      onClick={() => {
                        setShowPalette(false);
                        setQuery('');
                        router.push(tool.slug);
                      }}
                      className="flex w-full flex-col rounded-lg px-3 py-2 text-left transition-colors hover:bg-paper-deep disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <span className="text-sm font-medium text-ink">{tool.name}</span>
                      <span className="line-clamp-1 text-xs text-ink-secondary">
                        {tool.description}
                      </span>
                    </button>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
