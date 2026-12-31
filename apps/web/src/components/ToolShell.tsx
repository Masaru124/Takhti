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
      <div className="space-y-3 border-b-2 border-vermilion/80 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-secondary">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-medium transition-colors hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            All tools
          </Link>
          <span className="rounded bg-paper-deep px-2 py-0.5 font-mono-data text-[11px] text-ink-secondary">
            {id} / {RULE_SNAPSHOT_LABEL} ({RULE_SNAPSHOT_DATE})
          </span>
        </div>
        <div className="max-w-3xl">
          <h1 className="font-display text-3xl font-semibold leading-[1.12] tracking-[-0.02em] text-ink sm:text-[34px]">
            {title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-ink-secondary sm:text-[15px]">
            {subtitle}
          </p>
        </div>
        {note && (
          <p className="border-t border-rule pt-3 text-xs leading-relaxed text-ink-secondary">
            {note}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}
