import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { RULE_SNAPSHOT_DATE, RULE_SNAPSHOT_LABEL } from '@takhti/core';

interface ToolShellProps {
  id: string;
  title: string;
  subtitle: string;
  note?: string;
  children: React.ReactNode;
}

export function ToolShell({ id, title, subtitle, note, children }: ToolShellProps) {
  return (
    <div className="space-y-6">
      <div className="space-y-3 border-b border-rule pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary transition hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Hub
          </Link>
          <div className="flex items-center gap-2">
            <span className="rounded bg-sunk px-2 py-0.5 font-mono-data text-[11px] text-ink-secondary">
              {id}
            </span>
            <span className="rounded bg-sunk px-2 py-0.5 font-mono-data text-[11px] text-ink-secondary">
              Rules: {RULE_SNAPSHOT_LABEL} ({RULE_SNAPSHOT_DATE})
            </span>
          </div>
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
          <p className="mt-1 text-sm text-ink-secondary">{subtitle}</p>
        </div>
        {note && (
          <div className="rounded-lg border border-rule bg-sunk/60 px-3.5 py-2 text-xs text-ink-secondary">
            {note}
          </div>
        )}
      </div>
      {children}
    </div>
  );
}
