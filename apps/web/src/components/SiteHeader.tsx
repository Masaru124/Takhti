'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Search, ShieldCheck, Command, X, ArrowUpRight } from 'lucide-react';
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
      <header className="sticky top-0 z-30 border-b border-rule bg-paper/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link href="/" className="flex items-center gap-2.5 text-ink hover:opacity-85">
              <img src="/icon.svg" alt="" width={26} height={26} className="rounded-md" />
              <span className="text-base font-semibold tracking-tight">Takhti</span>
            </Link>
            <span className="hidden text-xs text-ink-secondary sm:inline">
              Local slate for Indian GST &amp; MSME files
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPalette(true)}
              className="hidden items-center gap-1.5 rounded-md border border-rule bg-surface px-2.5 py-1.5 text-xs text-ink-secondary transition hover:border-brass hover:text-ink sm:inline-flex"
              aria-label="Open command palette"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Jump</span>
              <kbd className="ml-1 inline-flex items-center gap-0.5 rounded bg-sunk px-1 py-0.5 font-mono-data text-[10px]">
                <Command className="h-2.5 w-2.5" />K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setShowPrivacy(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-surface px-2.5 py-1 text-xs font-medium text-ink transition hover:border-ok"
            >
              <span
                className={`h-2 w-2 rounded-full ${swReady ? 'bg-ok' : 'bg-brass'}`}
                aria-hidden="true"
              />
              <span>{swReady ? '0 uploads · Offline ready' : '0 uploads · Local'}</span>
            </button>

            <span className="hidden rounded-md bg-sunk px-2 py-1 font-mono-data text-[11px] text-ink-secondary md:inline">
              {RULE_SNAPSHOT_LABEL}
            </span>
          </div>
        </div>
      </header>

      {showPrivacy && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="privacy-title"
          onClick={() => setShowPrivacy(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-rule bg-surface p-5 shadow-lg"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-ok" />
                <h2 id="privacy-title" className="text-base font-semibold">
                  Verify Zero-Upload Privacy
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowPrivacy(false)}
                className="rounded p-1 text-ink-secondary hover:bg-sunk hover:text-ink"
                aria-label="Close privacy dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
              Takhti has <strong>no backend server</strong>, no database, and no analytics. Your
              files stay in this browser tab&apos;s RAM and disappear when you close it.
            </p>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-xs text-ink-secondary">
              <li>
                Production headers enforce <code className="font-mono-data">connect-src &apos;self&apos;</code>{' '}
                with SHA-256 hashed script CSP (no <code className="font-mono-data">unsafe-inline</code>{' '}
                scripts).
              </li>
              <li>Turn off Wi-Fi or switch DevTools → Network to Offline and run any tool.</li>
              <li>
                Rule snapshot: <span className="font-mono-data">{RULE_SNAPSHOT_DATE}</span> (
                {RULE_SNAPSHOT_LABEL}).
              </li>
            </ol>
            <div className="mt-4 flex items-center justify-between border-t border-rule pt-3">
              <button
                type="button"
                onClick={() => {
                  localStorage.clear();
                  setShowPrivacy(false);
                }}
                className="text-xs font-medium text-vermilion hover:underline"
              >
                Clear saved local settings
              </button>
              <button
                type="button"
                onClick={() => setShowPrivacy(false)}
                className="rounded-md bg-ink px-3 py-1.5 text-xs font-medium text-paper hover:opacity-90"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {showPalette && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-ink/40 px-4 pt-20"
          role="dialog"
          aria-modal="true"
          aria-label="Command palette"
          onClick={() => setShowPalette(false)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-xl border border-rule bg-surface shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 border-b border-rule px-3 py-2.5">
              <Search className="h-4 w-4 text-ink-secondary" />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tools (GSTIN, Rule 46, calculator, 2B, IMS...)"
                className="w-full bg-transparent text-sm outline-none placeholder:text-ink-muted"
              />
              <button
                type="button"
                onClick={() => setShowPalette(false)}
                className="rounded px-1.5 py-0.5 font-mono-data text-[10px] text-ink-secondary hover:bg-sunk"
              >
                ESC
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
                      className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-sunk disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <div>
                        <div className="font-medium text-ink">
                          {tool.name}{' '}
                          <span className="ml-1.5 rounded bg-sunk px-1.5 py-0.5 font-mono-data text-[10px] text-ink-secondary">
                            {tool.status === 'live' ? tool.badge : tool.badge}
                          </span>
                        </div>
                        <div className="line-clamp-1 text-xs text-ink-secondary">
                          {tool.description}
                        </div>
                      </div>
                      {tool.status === 'live' && <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-muted" />}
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
